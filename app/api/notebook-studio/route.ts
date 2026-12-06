import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { requireBookProject } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  FACT_TYPE_LABELS,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type NotebookStudioReport,
  type StudioWebSource,
} from '@/lib/editorial';

export const maxDuration = 60;

interface NotebookStudioRequest {
  bookId?: string;
  includeWebResearch?: boolean;
}

const STUDIO_REPORT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: {
      type: Type.STRING,
      description:
        'Ritratto editoriale chiaro e profondo dell’opera (3-5 frasi in italiano vivo, concreto, zero luoghi comuni).',
    },
    narrativeThemes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Da 3 a 6 filoni tematici ricorrenti nell’opera.',
    },
    timeline: {
      type: Type.ARRAY,
      description: 'Cronologia ordinata degli eventi raccontati o collocabili nel libro.',
      items: {
        type: Type.OBJECT,
        properties: {
          period: { type: Type.STRING },
          event: { type: Type.STRING },
          sourceTitle: { type: Type.STRING },
        },
        required: ['period', 'event', 'sourceTitle'],
      },
    },
    peopleAndPlaces: {
      type: Type.ARRAY,
      description: 'Persone chiave, luoghi reali e ambienti presenti nei ricordi e capitoli.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          roleOrPlace: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['name', 'roleOrPlace', 'detail'],
      },
    },
    factualChecks: {
      type: Type.ARRAY,
      description:
        'Controlli tra fatti raccontati dall’autore, contesto storico verificato sul web e punti da chiarire.',
      items: {
        type: Type.OBJECT,
        properties: {
          claim: { type: Type.STRING },
          verificationNote: { type: Type.STRING },
          confidence: {
            type: Type.STRING,
            enum: ['confermato', 'contesto_storico', 'da_chiarire'],
          },
        },
        required: ['claim', 'verificationNote', 'confidence'],
      },
    },
    authorQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Da 4 a 6 domande mirate per l’autore per sbloccare dettagli mancanti o arricchire i capitoli.',
    },
    chapterRoadmap: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Passi editoriali chiari capitolo per capitolo (cosa è pronto e cosa espandere).',
    },
  },
  required: [
    'executiveSummary',
    'narrativeThemes',
    'timeline',
    'peopleAndPlaces',
    'factualChecks',
    'authorQuestions',
    'chapterRoadmap',
  ],
};

function extractWebSources(
  groundingChunks: Array<{ web?: { uri?: string; title?: string } }> | undefined
): StudioWebSource[] {
  if (!Array.isArray(groundingChunks)) return [];
  const seen = new Set<string>();
  const out: StudioWebSource[] = [];
  for (const chunk of groundingChunks) {
    const uri = chunk?.web?.uri?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    out.push({
      uri,
      title: chunk.web?.title?.trim() || uri,
    });
  }
  return out.slice(0, 8);
}

export async function POST(req: NextRequest) {
  try {
    const incoming = (await req.json()) as NotebookStudioRequest;
    const { state } = await requireBookProject(req, incoming);
    const body: NotebookStudioRequest = incoming;
    if (!state) {
      return NextResponse.json(
        { error: 'Manca il progetto del libro da analizzare nello Studio.' },
        { status: 400 }
      );
    }

    const reg = state.registry;
    const chapters = [...(state.chapters ?? [])].sort((a, b) => a.order - b.order);
    const ideas = state.ideas ?? [];

    const hasEnoughMaterial =
      chapters.length > 0 ||
      ideas.length > 0 ||
      Boolean(reg.bookConcept?.trim()) ||
      Boolean(reg.bookMeaning?.trim());

    if (!hasEnoughMaterial) {
      return NextResponse.json(
        {
          error:
            'Racconta prima un’idea, carica un appunto o crea almeno un capitolo: poi lo Studio Notebook preparerà cronologia, schede e verifiche.',
        },
        { status: 400 }
      );
    }

    const authorDisplay = getDisplayAuthorName(reg.authorName);
    const bookDisplay = getDisplayBookTitle(reg.bookWorkingTitle);

    const chaptersBlock = chapters
      .map(
        (c) =>
          `Cap. ${c.order}: "${c.title}" [${BOOK_CHAPTER_STATUS_LABELS[c.status]}]\nRiassunto: ${c.summary}\nContenuto: ${c.content.slice(0, 2600)}\nPunti aperti: ${c.missingDetails.join('; ') || 'Nessuno'}`
      )
      .join('\n\n---\n\n');

    const ideasBlock = ideas
      .slice(-40)
      .map(
        (i) =>
          `- [${i.category} / ${FACT_TYPE_LABELS[i.factType]}] ${i.title}: ${i.content.slice(0, 900)}`
      )
      .join('\n');

    const ai = getGeminiClient();

    let webResearchSummary = '';
    let webSources: StudioWebSource[] = [];

    if (body.includeWebResearch !== false) {
      try {
        const searchRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Sei un ricercatore storico ed editoriale italiano per il libro "${bookDisplay}" di ${authorDisplay}.
Esamina le fonti qui sotto e usa Ricerca Google per verificare SOLO il contesto storico, geografico o culturale reale (date di eventi pubblici, luoghi citati, usi d'epoca) che può aiutare l'autore a non commettere imprecisioni. Non inventare nulla sulla vita privata dell'autore.

IDEA: ${reg.bookConcept || 'Non indicata'}
FONTI E RICORDI:
${ideasBlock.slice(0, 4500)}

CAPITOLI:
${chaptersBlock.slice(0, 5000)}

Scrivi una sintesi concisa in italiano (max 250 parole) di ciò che emerge dalle verifiche di contesto storico/geografico.`,
          config: {
            tools: [{ googleSearch: {} }, { urlContext: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        });

        webResearchSummary = (searchRes.text ?? '').trim();
        const chunks = searchRes.candidates?.[0]?.groundingMetadata
          ?.groundingChunks as
          | Array<{ web?: { uri?: string; title?: string } }>
          | undefined;
        webSources = extractWebSources(chunks);
      } catch (searchErr) {
        console.warn('Ricerca web contestuale Studio non disponibile:', searchErr);
      }
    }

    const synthesisPrompt = `Sei la "Guida di Studio & Ricerca" (livello Google NotebookLM Studio) per il libro "${bookDisplay}" di ${authorDisplay}.
Analizza in profondità tutto il manoscritto e tutte le fonti dell'autore per costruire la Bibbia Editoriale dell'opera.

SCHEDA OPERA:
- Titolo: ${bookDisplay} ${reg.bookSubtitle ? `— ${reg.bookSubtitle}` : ''}
- Idea: ${reg.bookConcept || 'Non ancora definita'}
- Significato: ${reg.bookMeaning || 'Non ancora definito'}
- Stile concordato: ${reg.styleGuidelines || reg.genreAndTone || 'Naturale e curato'}
- Confini / esclusioni: ${reg.boundariesAndExclusions || 'Nessuno'}
- Fatti già confermati: ${reg.confirmedFacts.join('; ') || 'Nessuno'}
- Elementi da verificare: ${reg.itemsToVerify.join('; ') || 'Nessuno'}

CAPITOLI ATTUALI:
${chaptersBlock || 'Nessun capitolo creato ancora.'}

ARCHIVIO RICORDI E FONTI:
${ideasBlock || 'Nessun ricordo aggiuntivo.'}

${
  webResearchSummary
    ? `CONTESTO STORICO E GEOGRAFICO VERIFICATO VIA RICERCA GOOGLE:\n${webResearchSummary}\n`
    : ''
}
REGOLE TASSATIVE:
1. Fedeltà totale alle fonti dell'autore: mai inventare date o persone assenti dai testi.
2. In factualChecks distingui sempre chiaramente tra "confermato" (esplicitamente detto dall'autore), "contesto_storico" (confermato da fonti storiche/geografiche generali) e "da_chiarire" (dettaglio che solo l'autore può confermare).
3. In authorQuestions scrivi domande brevi, calorose, concrete e utili da girare direttamente all'autore.
4. Italiano impeccabile, caldo, zero luoghi comuni.`;

    const structuredRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: synthesisPrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: STUDIO_REPORT_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      },
    });

    const rawText = (structuredRes.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Lo Studio non ha restituito la guida dell’opera. Riprova tra poco.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Omit<
      NotebookStudioReport,
      'generatedAt' | 'webSources'
    >;

    const report: NotebookStudioReport = {
      generatedAt: new Date().toISOString(),
      executiveSummary: parsed.executiveSummary || '',
      narrativeThemes: Array.isArray(parsed.narrativeThemes) ? parsed.narrativeThemes : [],
      timeline: Array.isArray(parsed.timeline) ? parsed.timeline : [],
      peopleAndPlaces: Array.isArray(parsed.peopleAndPlaces) ? parsed.peopleAndPlaces : [],
      factualChecks: Array.isArray(parsed.factualChecks) ? parsed.factualChecks : [],
      authorQuestions: Array.isArray(parsed.authorQuestions) ? parsed.authorQuestions : [],
      chapterRoadmap: Array.isArray(parsed.chapterRoadmap) ? parsed.chapterRoadmap : [],
      webSources,
    };

    return NextResponse.json(report);
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) {
      return NextResponse.json({ error: securityFailure.message }, { status: securityFailure.status });
    }
    console.error('Errore API /api/notebook-studio:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Errore durante la creazione della Guida di Studio.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
