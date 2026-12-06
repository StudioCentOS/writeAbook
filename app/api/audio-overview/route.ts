import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient, getTtsGeminiClient } from '@/lib/gemini';
import { requireBookProject } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  getDisplayAuthorName,
  getDisplayBookTitle,
} from '@/lib/editorial';

export const maxDuration = 60;

interface AudioOverviewRequest {
  bookId?: string;
  focusChapterId?: string;
}

interface ScriptTurn {
  speaker: 'Marco' | 'Elena';
  line: string;
}

const SCRIPT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    turns: {
      type: Type.ARRAY,
      description: 'Da 6 a 8 battute naturali e vivaci alternate tra Marco ed Elena in italiano caloroso.',
      items: {
        type: Type.OBJECT,
        properties: {
          speaker: {
            type: Type.STRING,
            enum: ['Marco', 'Elena'],
          },
          line: {
            type: Type.STRING,
          },
        },
        required: ['speaker', 'line'],
      },
    },
  },
  required: ['turns'],
};

function stripClarificationTags(text: string): string {
  return text
    .replace(/\[DA CHIARIRE[^\]]*\]/gi, '')
    .replace(/\[DA CHIEDERE[^\]]*\]/gi, '')
    .trim();
}

function cleanDisplayTranscriptLine(text: string): string {
  return stripClarificationTags(text)
    .replace(/<breath>/gi, '')
    .replace(/\|mhm\|/gi, 'mhm')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const incoming = (await req.json()) as AudioOverviewRequest;
    const { state } = await requireBookProject(req, incoming);
    const body: AudioOverviewRequest = incoming;
    if (!state) {
      return NextResponse.json(
        { error: 'Manca il contenuto del libro da raccontare.' },
        { status: 400 }
      );
    }

    const reg = state.registry;
    const displayAuthor = getDisplayAuthorName(reg.authorName);
    const displayTitle = getDisplayBookTitle(reg.bookWorkingTitle);
    const directAuthor = reg.authorName?.trim() || "l'autore";

    const focusChapter = body.focusChapterId
      ? (state.chapters ?? []).find((c) => c.id === body.focusChapterId)
      : undefined;

    const chaptersSummary = [...(state.chapters ?? [])]
      .sort((a, b) => a.order - b.order)
      .slice(0, 8)
      .map(
        (c) =>
          `Cap. ${c.order}: ${c.title} (${BOOK_CHAPTER_STATUS_LABELS[c.status]}) — ${c.summary || c.content.slice(0, 350)}`
      )
      .join('\n');

    const sourcesSummary = (state.ideas ?? [])
      .slice(-12)
      .map((i) => `- ${i.title}: ${i.content.slice(0, 220)}`)
      .join('\n');

    const hasMaterial =
      Boolean(focusChapter) ||
      chaptersSummary.length > 0 ||
      sourcesSummary.length > 0 ||
      Boolean(reg.bookConcept);
    if (!hasMaterial) {
      return NextResponse.json(
        {
          error:
            'Racconta prima almeno una piccola idea o un ricordo: poi potrò farti ascoltare il racconto audio del tuo libro.',
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const focusInstruction = focusChapter
      ? `FOCUS SPECIALE SU QUESTO CAPITOLO:
Capitolo ${focusChapter.order} — "${focusChapter.title}"
Riassunto: ${focusChapter.summary}
Testo: ${focusChapter.content.slice(0, 2200)}
Domande aperte: ${focusChapter.missingDetails.join('; ') || 'Nessuna'}
Commentate insieme quanto è riuscito questo capitolo e quale piccolo dettaglio ${directAuthor} potrebbe aggiungere.`
      : `TITOLO ATTUALE: ${displayTitle}
IDEA CENTRALE: ${reg.bookConcept || 'In fase di definizione'}
SIGNIFICATO: ${reg.bookMeaning || 'Da raccontare'}
CAPITOLI:
${chaptersSummary || 'Ancora nessun capitolo scritto'}
RICORDI E FONTI:
${sourcesSummary || 'Prime idee raccolte'}`;

    const scriptPrompt = `Crea un breve approfondimento podcast (6-8 battute alternate, circa 190-230 parole complessive) tra due editor e amici italiani, Marco ed Elena, che stanno leggendo con sincero coinvolgimento il libro "${displayTitle}" scritto da ${displayAuthor}.
REGOLE TASSATIVE:
- Usa SOLO i dettagli reali presenti qui sotto. NON inventare mai date, nomi o episodi assenti.
- Tono caldo, vivo, radiofonico e rispettoso, parlando direttamente all'autore con il "tu"${reg.authorName?.trim() ? ` oppure chiamando ${reg.authorName.trim()}` : ''}.
- Rendi il ritmo autentico: puoi inserire qualche naturale <breath> prima di una frase importante o un |mhm| di ascolto spontaneo all'inizio di 1-2 battute, senza esagerare.
- Evidenziate immagini o momenti specifici già presenti nei capitoli e chiudete con un incoraggiamento concreto su quale scena raccontare adesso.

${focusInstruction}`;

    const scriptRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: scriptPrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: SCRIPT_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });

    const parsed = JSON.parse((scriptRes.text ?? '{}').trim()) as { turns?: ScriptTurn[] };
    const turns = (parsed.turns ?? []).filter((t) => t.line && t.line.trim()).slice(0, 8);

    if (turns.length < 2) {
      return NextResponse.json(
        { error: 'Non sono riuscito a preparare il dialogo audio. Riprova tra qualche secondo.' },
        { status: 502 }
      );
    }

    const ttsAi = getTtsGeminiClient();
    const parts = turns.map((turn) => ({
      text: `${turn.speaker}: ${stripClarificationTags(turn.line)}`,
      speechMetadata: {
        speaker: turn.speaker,
        style:
          turn.speaker === 'Marco'
            ? 'Caldo, rassicurante e appassionato di storie italiane'
            : 'Solare, chiara e incoraggiante verso l’autore',
      },
    }));

    let ttsRes;
    try {
      ttsRes = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: 'Marco',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Puck' },
                  },
                },
                {
                  speaker: 'Elena',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                  },
                },
              ],
            },
          },
        },
      });
    } catch (multiErr) {
      console.warn('Fallback da gemini-3.8-flash-tts a voce singola:', multiErr);
      const dialogueNarrative = turns
        .map((t) => `${t.speaker}: ${stripClarificationTags(t.line)}`)
        .join('\n');
      ttsRes = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Leggi in italiano con tono caldo, espressivo e rassicurante questo dialogo radiofonico sul libro "${displayTitle}":\n\n${dialogueNarrative}`,
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
    }

    const audioPart = (ttsRes.candidates?.[0]?.content?.parts ?? []).find(
      (p) => p.inlineData?.data
    );
    const audioBase64 = audioPart?.inlineData?.data;
    const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

    if (!audioBase64) {
      return NextResponse.json(
        { error: 'La voce del riepilogo audio non è disponibile in questo momento.' },
        { status: 502 }
      );
    }

    const displayTurns = turns.map((turn) => ({
      speaker: turn.speaker,
      line: cleanDisplayTranscriptLine(turn.line),
    }));

    return NextResponse.json({
      audioBase64,
      mimeType,
      turns: displayTurns,
    });
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) {
      return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    }
    console.error('Errore API /api/audio-overview:', error);
    return NextResponse.json(
      {
        error:
          'Non riesco a preparare il racconto audio in questo momento. Puoi comunque leggere tutti i capitoli sullo schermo.',
      },
      { status: 500 }
    );
  }
}
