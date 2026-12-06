import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import { authenticateFirebaseRequest, securityErrorResponse } from '@/lib/server/requestAuth';
import {
  PROJECT_FORMAT_LABELS,
  getDisplayAuthorName,
  type OnboardingBlueprintResult,
  type OnboardingWizardInput,
} from '@/lib/editorial';

const BLUEPRINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    suggestedTitle: {
      type: Type.STRING,
      description:
        'Titolo caldo e curato per l’opera (se l’autore ha già scritto un titolo chiaro, mantienilo identico o migliorane solo la punteggiatura; altrimenti proponi un titolo elegante adatto all’idea).',
    },
    suggestedSubtitle: {
      type: Type.STRING,
      description: 'Breve sottotitolo editoriale (opzionale, 4-10 parole).',
    },
    suggestedTagline: {
      type: Type.STRING,
      description: 'Breve frase poetica o chiarificatrice da mostrare sotto il titolo in copertina.',
    },
    suggestedCoverTheme: {
      type: Type.STRING,
      enum: ['lapis', 'avorio', 'bordeaux', 'bosco'],
    },
    suggestedCoverMotif: {
      type: Type.STRING,
      enum: ['penna', 'onde', 'bussola', 'ulivo', 'casa', 'nessuno'],
    },
    refinedStyleGuidelines: {
      type: Type.STRING,
      description:
        'Regole pratiche di voce e stile in 2-3 frasi chiare in italiano, calibrate su stile richiesto, tipo di informazioni e obiettivi.',
    },
    plannedStructureSummary: {
      type: Type.STRING,
      description:
        'Descrizione sintetica in 2-3 frasi della struttura dei capitoli e del ritmo di scrittura scelto.',
    },
    plannedChapters: {
      type: Type.ARRAY,
      description:
        'Scaletta ordinata dei capitoli iniziali (esattamente il numero richiesto, tra 1 e 20) coerente con formato, tipi di capitoli e significato dell’opera.',
      items: {
        type: Type.OBJECT,
        properties: {
          order: { type: Type.INTEGER },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
        },
        required: ['order', 'title', 'summary'],
      },
    },
    welcomeReply: {
      type: Type.STRING,
      description:
        'Messaggio iniziale caldo, semplice e rassicurante dell’assistente in chat "Parla", che dimostra di aver capito stile, significato, obiettivi, ritmo e copertina, e fa UNA sola domanda chiara per iniziare.',
    },
    starterPrompts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Esattamente 4 brevi pulsanti di avvio (massimo 7 parole ciascuno) su misura per iniziare subito a raccontare.',
    },
  },
  required: [
    'suggestedTitle',
    'suggestedSubtitle',
    'suggestedTagline',
    'suggestedCoverTheme',
    'suggestedCoverMotif',
    'refinedStyleGuidelines',
    'plannedStructureSummary',
    'plannedChapters',
    'welcomeReply',
    'starterPrompts',
  ],
};

export async function POST(req: NextRequest) {
  try {
    await authenticateFirebaseRequest(req);
    const rawInput = (await req.json()) as unknown;
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
      return NextResponse.json({ error: 'Dati di configurazione iniziale non validi.' }, { status: 400 });
    }
    const input = rawInput as OnboardingWizardInput;
    const inputRecord = rawInput as Record<string, unknown>;
    const projectFormats = ['libro_singolo', 'saga', 'multi_capitolo'] as const;
    const coverThemes = ['lapis', 'avorio', 'bordeaux', 'bosco'] as const;
    const coverMotifs = ['penna', 'onde', 'bussola', 'ulivo', 'casa', 'nessuno'] as const;
    if (
      typeof input.projectFormat !== 'string' ||
      !projectFormats.includes(input.projectFormat as (typeof projectFormats)[number])
    ) {
      return NextResponse.json({ error: 'Scegli un formato libro valido.' }, { status: 400 });
    }
    if (
      input.coverTheme !== undefined &&
      !coverThemes.includes(input.coverTheme as (typeof coverThemes)[number])
    ) {
      return NextResponse.json({ error: 'Tema copertina non valido.' }, { status: 400 });
    }
    if (
      input.coverMotif !== undefined &&
      !coverMotifs.includes(input.coverMotif as (typeof coverMotifs)[number])
    ) {
      return NextResponse.json({ error: 'Simbolo copertina non valido.' }, { status: 400 });
    }

    const textFieldLimits: Record<string, number> = {
      authorName: 120,
      seriesName: 200,
      bookWorkingTitle: 200,
      bookSubtitle: 260,
      bookConcept: 4_000,
      bookMeaning: 3_000,
      writingGoals: 2_000,
      dailyWritingFrequency: 200,
      informationTypes: 1_500,
      writingStyle: 200,
      writingStyleCustom: 1_000,
      chapterTypesSummary: 1_500,
      coverTagline: 400,
    };
    for (const [field, maxLength] of Object.entries(textFieldLimits)) {
      const value = inputRecord[field];
      if (
        value !== undefined &&
        value !== null &&
        (typeof value !== 'string' || value.length > maxLength)
      ) {
        return NextResponse.json(
          { error: 'Uno dei campi di configurazione è troppo lungo o non valido.' },
          { status: 400 }
        );
      }
    }
    if (
      input.plannedChapterCount !== undefined &&
      (typeof input.plannedChapterCount !== 'number' ||
        !Number.isFinite(input.plannedChapterCount))
    ) {
      return NextResponse.json({ error: 'Numero di capitoli non valido.' }, { status: 400 });
    }
    if (
      input.volumeNumber !== undefined &&
      (typeof input.volumeNumber !== 'number' ||
        !Number.isInteger(input.volumeNumber) ||
        input.volumeNumber < 1 ||
        input.volumeNumber > 99)
    ) {
      return NextResponse.json({ error: 'Numero del volume non valido.' }, { status: 400 });
    }

    const ai = getGeminiClient();
    const clampedCount = Math.max(1, Math.min(20, Math.round(input.plannedChapterCount || 6)));
    const displayAuthor = getDisplayAuthorName(input.authorName);
    const styleLabel = [input.writingStyle, input.writingStyleCustom].filter(Boolean).join(' — ');

    const prompt = `Sei il direttore editoriale di un laboratorio di scrittura italiano semplicissimo da usare anche per chi non è pratico di tecnologia.
Hai appena raccolto le risposte di configurazione iniziale di un nuovo progetto editoriale. Il tuo compito è impostare subito tutto dietro le quinte (stile di voce, scaletta capitoli, copertina coerente e messaggio di benvenuto nella chat Parla).

DATI INSERITI DALL'AUTORE:
- Nome autore indicato: ${input.authorName?.trim() || 'Non indicato ancora (rivolgiti con calore usando il "tu" senza inventare nomi)'}
- Nome visualizzato in copertina: ${displayAuthor}
- Formato opera: ${PROJECT_FORMAT_LABELS[input.projectFormat]}${
      input.projectFormat === 'saga'
        ? ` (Collana: ${input.seriesName || 'Da definire'}, Volume ${input.volumeNumber || 1})`
        : ''
    }
- Titolo provvisorio scelto: ${input.bookWorkingTitle?.trim() || 'Nessuno ancora — proponine uno caldo e centrato'}
- Sottotitolo attuale: ${input.bookSubtitle?.trim() || 'Da proporre'}
- Idea / Testo di partenza: ${input.bookConcept?.trim() || 'L’autore la racconterà man mano'}
- Significato profondo dell’opera: ${input.bookMeaning?.trim() || 'Da approfondire insieme'}
- Obiettivi dell’autore: ${input.writingGoals?.trim() || 'Raccontare e dare forma compiuta al libro'}
- Frequenza di scrittura scelta: ${input.dailyWritingFrequency?.trim() || 'Ritmo quotidiano flessibile'}
- Tipi di informazioni presenti nel libro: ${input.informationTypes?.trim() || 'Contenuti da definire insieme all’autore'}
- Stile di scrittura scelto: ${styleLabel || 'Semplice, caldo e naturale'}
- Tipi di capitoli desiderati: ${input.chapterTypesSummary?.trim() || 'Capitoli equilibrati e scorrevoli'}
- Numero capitoli previsti da impostare subito: ${clampedCount}
- Tema colore copertina scelto: ${input.coverTheme || 'lapis'}
- Simbolo copertina scelto: ${input.coverMotif || 'penna'}
- Frase di copertina indicata: ${input.coverTagline?.trim() || 'Da proporre in base al significato'}

REGOLE TASSATIVE:
1. NON inventare mai episodi, date o nomi specifici non detti dall'autore. Le descrizioni dei capitoli devono essere schemi aperti e chiari ("Qui racconterai...") che guidano l'autore senza fabbricare fatti falsi.
2. Genera ESATTAMENTE ${clampedCount} elementi in plannedChapters con order da 1 a ${clampedCount}.
3. Se l'autore ha già scelto un titolo o tema colore o simbolo copertina specifico, rispettalo salvo rendere più eleganti eventuali dettagli mancanti (sottotitolo e frase di copertina).
4. In welcomeReply parla con calore, naturalezza e italiano semplicissimo (zero parole inglesi o tecniche), conferma ciò che hai appena preparato (stile, ritmo ${input.dailyWritingFrequency}, copertina e struttura) e fai UNA sola domanda facile per cominciare subito.
5. ZERO FRASI FATTE: titoli, sottotitoli, tagline, riassunti dei capitoli e welcomeReply non devono contenere luoghi comuni ("un viaggio tra passato e presente", "un mosaico di storie", "pagine di vita", "emozioni senza tempo") né aggettivi generici in serie. Usa parole concrete legate all'idea e al significato dichiarati dall'autore; se una frase potrebbe appartenere a qualsiasi altro libro, riscrivila.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: BLUEPRINT_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Il servizio editoriale non ha restituito la configurazione.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as OnboardingBlueprintResult;
    return NextResponse.json(parsed);
  } catch (error) {
    const securityResponse = securityErrorResponse(error);
    if (securityResponse) return securityResponse;
    console.error('Errore API /api/onboarding-blueprint:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Errore durante la preparazione guidata del libro.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
