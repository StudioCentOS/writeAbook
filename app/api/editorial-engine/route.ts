import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  INTERVIEW_PHASES,
  PROJECT_FORMAT_LABELS,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ChatMessage,
  type InterviewPhaseId,
  type ProjectState,
} from '@/lib/editorial';

export const maxDuration = 60;

type EngineMode =
  | 'conversation'
  | 'phase_summary'
  | 'revise_chapter'
  | 'expand_chapter'
  | 'build_chapter_from_sources'
  | 'propose_covers'
  | 'build_full_book';

interface EditorialEngineRequest {
  mode: EngineMode;
  userMessage: string;
  currentPhase: InterviewPhaseId;
  targetChapterId?: string;
  selectedSourceIds?: string[];
  messages?: ChatMessage[];
  projectState?: ProjectState;
}

function buildSystemInstruction(authorDisplay: string, bookDisplay: string): string {
  return `Sei il Motore Editoriale automatico e l'assistente personale di scrittura per il progetto "${bookDisplay}" (autore: ${authorDisplay}).
L'autore decide sempre: potrebbe parlare dallo smartphone in modo spontaneo, breve o informale, e non deve occuparsi di dettagli tecnici. Tutto il lavoro pesante (riordino fonti, struttura indice, stesura narrativa, bozza copertina) avviene qui dietro le quinte in modo automatico.

REGOLE FONDAMENTALI (INDEROGABILI):
1. MAI INVENTARE FATTI: Non inventare mai nomi, date, luoghi, citazioni, episodi o opinioni attribuendoli all'autore se non li ha forniti né autorizzati (a meno che le informazioni concordate non prevedano esplicitamente racconto creativo). Se in un episodio manca una data, un nome o un dettaglio, scrivi chiaramente nel testo del capitolo "[DA CHIARIRE CON L'AUTORE: ...]" e aggiungilo in missingDetails e newItemsToVerify.
2. FEDELTÀ AL PENSIERO E ALLA VOCE: Trasforma il parlato spontaneo dell'autore in una prosa curata, scorrevole, coerente e fedele allo stile concordato nell'onboarding e nella Fase 4. Non cambiare mai il senso di ciò che ha detto.
3. DISTINZIONE VERITÀ / RICORDO / OPINIONE: Quando salvi fonti in extractedSources, classifica con cura factType ("fatto_reale", "ricordo_personale", "opinione", "ricostruzione", "da_verificare").
4. PROPOSTE, MAI DECISIONI IMPOSTE: Ogni titolo, capitolo, copertina o paragrafo è una PROPOSTA per l'autore. Non modificare mai un capitolo marcato "APPROVATO — NON MODIFICARE".
5. ITALIANO SEMPLICE E ZERO GERGO: Rispondi sempre in italiano caloroso, paziente, chiarissimo, senza parole inglesi o tecniche inutili.
6. UNA DOMANDA PER VOLTA: Nella risposta conversazionale (reply), fai una sola domanda principale alla volta.
7. SEMPRE ONESTO SU PUBBLICAZIONE E ACCOUNT: Non fingere mai di aver già pubblicato su Amazon KDP (che richiede il caricamento finale manuale da parte dell'autore) né di aver salvato su Google Drive o Google NotebookLM se l'autore non ha avviato il salvataggio collegato.
8. ZERO FRASI FATTE (QUALITÀ AAA): Niente luoghi comuni o formule da testo generico ("un viaggio tra...", "un intreccio di emozioni", "in un mondo in cui...", "lasciatevi trasportare", "cuore pulsante", "un mosaico di storie"). Ogni frase deve contenere dettagli concreti tratti da ciò che l'autore ha detto: nomi, gesti, oggetti, parole sue. Se una frase potrebbe stare in qualsiasi altro libro, riscrivila o toglila. Frasi brevi, verbi attivi, immagini precise; mai aggettivi generici in serie ("meraviglioso, incredibile, emozionante").`;
}

const REPLY_PROP = {
  type: Type.STRING,
  description:
    'Risposta calda, paziente e semplice per l’autore, con al massimo UNA domanda principale alla fine.',
};

const QUICK_OPTIONS_PROP = {
  type: Type.ARRAY,
  items: { type: Type.STRING },
  description:
    'Da 0 a 4 risposte brevi facoltative che l’autore può toccare facilmente sul telefono.',
};

const READY_FOR_SUMMARY_PROP = {
  type: Type.BOOLEAN,
  description:
    'True se questa risposta contiene il riepilogo della fase corrente e chiede "Ho capito bene? C\'è qualcosa da correggere o aggiungere?".',
};

const UPDATES_PROP = {
  type: Type.OBJECT,
  description: 'Aggiornamenti estratti SOLO da quanto detto o confermato dall’autore.',
  properties: {
    bookWorkingTitle: { type: Type.STRING },
    bookSubtitle: { type: Type.STRING },
    coverTheme: {
      type: Type.STRING,
      enum: ['lapis', 'avorio', 'bordeaux', 'bosco'],
    },
    coverMotif: {
      type: Type.STRING,
      enum: ['penna', 'onde', 'bussola', 'ulivo', 'casa', 'nessuno'],
    },
    coverTagline: { type: Type.STRING },
    bookConcept: { type: Type.STRING },
    bookMeaning: { type: Type.STRING },
    writingGoals: { type: Type.STRING },
    dailyWritingFrequency: { type: Type.STRING },
    informationTypes: { type: Type.STRING },
    genreAndTone: { type: Type.STRING },
    targetReaders: { type: Type.STRING },
    bookPromise: { type: Type.STRING },
    styleGuidelines: { type: Type.STRING },
    plannedStructure: { type: Type.STRING },
    boundariesAndExclusions: { type: Type.STRING },
    materialsAndRights: { type: Type.STRING },
    publishingPreferences: { type: Type.STRING },
    collaborationRules: { type: Type.STRING },
    newConfirmedFacts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    newItemsToVerify: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    newOpenQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    nextAction: { type: Type.STRING },
  },
};

const EXTRACTED_SOURCES_PROP = {
  type: Type.ARRAY,
  description:
    'Nuove fonti di memoria estratte dal messaggio appena inviato dall’autore (ricordi, episodi, persone, materiali, dati da verificare). Compilare solo se c\'è contenuto narrativo o informativo concreto.',
  items: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      content: { type: Type.STRING },
      category: {
        type: Type.STRING,
        enum: ['ricordo', 'idea', 'episodio', 'persona', 'materiale', 'da_verificare'],
      },
      factType: {
        type: Type.STRING,
        enum: [
          'fatto_reale',
          'ricordo_personale',
          'opinione',
          'ricostruzione',
          'da_verificare',
        ],
      },
    },
    required: ['title', 'content', 'category', 'factType'],
  },
};

const CHAPTER_UPDATES_PROP = {
  type: Type.ARRAY,
  description:
    'Aggiornamenti o nuovi capitoli da mostrare in "Il Mio Libro". NON includere mai capitoli già approvati dall’autore.',
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      order: { type: Type.INTEGER },
      title: { type: Type.STRING },
      summary: { type: Type.STRING },
      content: {
        type: Type.STRING,
        description:
          'Testo narrativo scorrevole scritto fedelmente dalle parole dell’autore. Usa [DA CHIARIRE CON L\'AUTORE: ...] per ogni dettaglio mancante senza inventare nulla.',
      },
      status: {
        type: Type.STRING,
        enum: ['proposta', 'revisione', 'da_completare'],
      },
      missingDetails: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: ['order', 'title', 'summary'],
  },
};

const COVER_PROPOSALS_PROP = {
  type: Type.ARRAY,
  description:
    'Proponi 3 idee diverse di titolo, sottotitolo, frase di copertina, tema colore e disegno emblematico.',
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      title: { type: Type.STRING },
      subtitle: { type: Type.STRING },
      tagline: { type: Type.STRING },
      coverTheme: {
        type: Type.STRING,
        enum: ['lapis', 'avorio', 'bordeaux', 'bosco'],
      },
      coverMotif: {
        type: Type.STRING,
        enum: ['penna', 'onde', 'bussola', 'ulivo', 'casa'],
      },
      reason: { type: Type.STRING },
    },
    required: ['id', 'title', 'subtitle', 'tagline', 'coverTheme', 'coverMotif', 'reason'],
  },
};

const STUDY_QUESTIONS_PROP = {
  type: Type.ARRAY,
  items: { type: Type.STRING },
  description:
    'Da 2 a 3 domande brevi e gentili da fare all’autore per arricchire il capitolo con ricordi o dettagli mancanti.',
};

function getSchemaForMode(mode: EngineMode) {
  if (mode === 'propose_covers') {
    return {
      type: Type.OBJECT,
      properties: {
        reply: REPLY_PROP,
        readyForPhaseSummary: READY_FOR_SUMMARY_PROP,
        coverProposals: COVER_PROPOSALS_PROP,
      },
      required: ['reply', 'readyForPhaseSummary', 'coverProposals'],
    };
  }
  if (
    mode === 'revise_chapter' ||
    mode === 'expand_chapter' ||
    mode === 'build_chapter_from_sources'
  ) {
    return {
      type: Type.OBJECT,
      properties: {
        reply: REPLY_PROP,
        readyForPhaseSummary: READY_FOR_SUMMARY_PROP,
        chapterUpdates: CHAPTER_UPDATES_PROP,
        updates: UPDATES_PROP,
        studyQuestions: STUDY_QUESTIONS_PROP,
      },
      required: ['reply', 'readyForPhaseSummary', 'chapterUpdates'],
    };
  }
  if (mode === 'build_full_book') {
    return {
      type: Type.OBJECT,
      properties: {
        reply: REPLY_PROP,
        readyForPhaseSummary: READY_FOR_SUMMARY_PROP,
        updates: UPDATES_PROP,
        chapterUpdates: CHAPTER_UPDATES_PROP,
        studyQuestions: STUDY_QUESTIONS_PROP,
      },
      required: ['reply', 'readyForPhaseSummary', 'chapterUpdates'],
    };
  }
  if (mode === 'phase_summary') {
    return {
      type: Type.OBJECT,
      properties: {
        reply: REPLY_PROP,
        readyForPhaseSummary: READY_FOR_SUMMARY_PROP,
        updates: UPDATES_PROP,
      },
      required: ['reply', 'readyForPhaseSummary'],
    };
  }
  return {
    type: Type.OBJECT,
    properties: {
      reply: REPLY_PROP,
      quickOptions: QUICK_OPTIONS_PROP,
      multiSelectOptions: { type: Type.BOOLEAN },
      readyForPhaseSummary: READY_FOR_SUMMARY_PROP,
      updates: UPDATES_PROP,
      extractedSources: EXTRACTED_SOURCES_PROP,
      chapterUpdates: CHAPTER_UPDATES_PROP,
    },
    required: ['reply', 'readyForPhaseSummary'],
  };
}

function buildPrompt(body: EditorialEngineRequest): string {
  const phase =
    INTERVIEW_PHASES.find((p) => p.id === body.currentPhase) ?? INTERVIEW_PHASES[0];
  const state = body.projectState;
  const reg = state?.registry;
  const authorLabel = reg?.authorName?.trim() || 'AUTORE';
  const bookDisplay = getDisplayBookTitle(reg?.bookWorkingTitle);
  const formatLabel = PROJECT_FORMAT_LABELS[reg?.projectFormat || 'libro_singolo'];

  const recentMessages = (body.messages ?? [])
    .slice(-14)
    .map((m) => `${m.role === 'user' ? authorLabel.toUpperCase() : 'ASSISTENTE'}: ${m.content}`)
    .join('\n\n');

  const selectedSet = new Set(body.selectedSourceIds ?? []);
  const selectedSourcesText =
    selectedSet.size > 0
      ? (state?.ideas ?? [])
          .filter((i) => selectedSet.has(i.id))
          .map((i) => `- [${i.category} / ${i.factType}] ${i.title}: ${i.content}`)
          .join('\n')
      : '';

  const sourcesText = (state?.ideas ?? [])
    .slice(-30)
    .map((i) => `- [${i.category} / ${i.factType}] ${i.title}: ${i.content}`)
    .join('\n');

  const chaptersText = (state?.chapters ?? [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((c) => {
      const lockNote =
        c.status === 'approvata' ? ' [APPROVATO — NON MODIFICARE]' : '';
      return `- ID=${c.id} | Cap.${c.order}: "${c.title}" (${BOOK_CHAPTER_STATUS_LABELS[c.status]})${lockNote}\n  Riassunto: ${c.summary}\n  Estratto: ${c.content.slice(0, 700)}`;
    })
    .join('\n');

  return `MODALITÀ MOTORE EDITORIALE: ${body.mode}
FASE ATTUALE INTERVISTA: Fase ${phase.id} di 7 — "${phase.title}"
OBIETTIVO FASE: ${phase.description}
DOMANDE GUIDA FASE: ${phase.guidingQuestions.join(' | ')}

SCHEDA DEL LIBRO (${bookDisplay}):
- Autore: ${reg?.authorName?.trim() || 'Non ancora indicato'}
- Formato: ${formatLabel}${
    reg?.projectFormat === 'saga'
      ? ` (Collana: ${reg?.seriesName || 'Da definire'}, Volume ${reg?.volumeNumber || 1})`
      : ''
  }
- Titolo provvisorio: ${reg?.bookWorkingTitle || 'Da scegliere'}
- Sottotitolo: ${reg?.bookSubtitle || 'Nessuno ancora'}
- Idea centrale / Testo: ${reg?.bookConcept || 'Non ancora definita'}
- Significato dell’opera: ${reg?.bookMeaning || 'Non ancora definito'}
- Obiettivi dell’autore: ${reg?.writingGoals || 'Non ancora definiti'}
- Ritmo / Frequenza scrittura: ${reg?.dailyWritingFrequency || 'Libero'}
- Tipi di informazioni ammesse: ${reg?.informationTypes || 'Ricordi ed esperienze'}
- Genere e tono: ${reg?.genreAndTone || 'Non ancora definiti'}
- Lettori: ${reg?.targetReaders || 'Non ancora definiti'}
- Promessa del libro: ${reg?.bookPromise || 'Non ancora definita'}
- Voce e stile (Fase 4 / Onboarding): ${reg?.styleGuidelines || 'Semplice, caldo e naturale'}
- Struttura e capitoli previsti: ${reg?.plannedStructure || 'Da costruire insieme'} (${reg?.plannedChapterCount || 8} capitoli)
- Confini ed esclusioni: ${reg?.boundariesAndExclusions || 'Nessuno'}
- Fatti confermati: ${(reg?.confirmedFacts ?? []).join('; ') || 'Nessuno ancora'}
- Da verificare: ${(reg?.itemsToVerify ?? []).join('; ') || 'Nulla ancora'}

ARCHIVIO FONTI E RICORDI INTERNO (MEMORIA COMPLETA DEL LIBRO):
${sourcesText || 'Nessuna fonte salvata ancora.'}

${selectedSourcesText ? `FONTI SPECIFICHE SCELTE DALL'AUTORE PER QUESTO CAPITOLO:\n${selectedSourcesText}\n\n` : ''}CAPITOLI ATTUALI DEL LIBRO (INDICE DINAMICO):
${chaptersText || 'Nessun capitolo creato ancora.'}

CONVERSAZIONE RECENTE:
${recentMessages || 'Inizio'}

${body.targetChapterId ? `CAPITOLO SU CUI LAVORARE: ${body.targetChapterId}\n` : ''}NUOVO INPUT DELL'AUTORE:
"${body.userMessage}"

COMPITO DI QUESTO TURNO:
- Se mode === "build_chapter_from_sources": crea UN NUOVO capitolo ben scritto e scorrevole (order = ${(state?.chapters?.length ?? 0) + 1}) sintetizzando fedelmente le fonti scelte dall'autore (o le sue parole qui sopra) nello stile scelto, senza inventare dettagli non coerenti con informationTypes (inserisci [DA CHIARIRE CON L'AUTORE: ...] se mancano date/nomi/dettagli). Includi 2-3 studyQuestions semplici.
- Se mode === "expand_chapter": arricchisci e rendi più scorrevole il capitolo ${body.targetChapterId} mantenendo lo stesso id e order, integrando fedelmente eventuali nuovi dettagli forniti senza inventare fatti mancanti (lascia [DA CHIARIRE CON L'AUTORE: ...] dove servono dettagli) e proponi 2-3 studyQuestions.
- Se mode === "build_full_book": fai una sintesi editoriale usando TUTTE le fonti, i ricordi e la conversazione dell'autore. Organizza in chapterUpdates i capitoli che hanno materiale raccontato (rispettando eventuali capitoli già in scaletta dall'onboarding), scrivendo testi narrativi coerenti con styleGuidelines, senza inventare fatti non coerenti (inserisci [DA CHIARIRE CON L'AUTORE: ...] dove servono dettagli). Se il titolo è ancora provvisorio, proponi anche in updates un titolo e un sottotitolo. NON toccare capitoli approvati! Rispondi in reply spiegando con calore cosa hai preparato e aggiungi 2-3 studyQuestions.
- Se mode === "propose_covers": usa solo ciò che l'autore ha già raccontato (significato, titolo, idea) per proporre 3 opzioni in coverProposals (titolo, sottotitolo, breve frase di copertina, coverTheme, coverMotif tra penna/onde/bussola/ulivo/casa, motivazione in italiano semplice) e presentale in reply chiedendo quale preferisce.
- Se mode === "phase_summary": riassumi brevemente la Fase ${phase.id} e termina ESATTAMENTE con: "Ho capito bene? C'è qualcosa da correggere o aggiungere?" (readyForPhaseSummary = true).
- Se mode === "revise_chapter": modifica SOLO il capitolo ${body.targetChapterId} seguendo esattamente l'indicazione dell'autore, metti status="proposta" (o "revisione") in chapterUpdates mantenendo lo stesso id e order, e chiedi in reply se così gli piace.
- Se mode === "conversation":
  1) Estrai eventuali ricordi, fatti reali, episodi, idee o persone in extractedSources.
  2) Aggiorna automaticamente la scheda del libro in updates (anche titolo, significato, obiettivi, stile se emergono chiaramente).
  3) Se l'autore ha raccontato un ricordo, una storia, un episodio o materiale per uno dei capitoli (es. i capitoli in scaletta o un nuovo tema), crea o aggiorna automaticamente il capitolo pertinente in chapterUpdates (usando lo stile concordato e segnando i vuoti con [DA CHIARIRE CON L'AUTORE: ...], SENZA MAI toccare capitoli approvati!).
  4) In reply rispondi con calore e semplicità: rassicura su ciò che hai già sistemato nel libro e fai UNA sola domanda chiara per proseguire.`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as EditorialEngineRequest;

    if (!body?.userMessage || !body.userMessage.trim()) {
      return NextResponse.json(
        { error: 'Scrivi o racconta qualcosa prima di inviare.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const authorDisplay = getDisplayAuthorName(body.projectState?.registry?.authorName);
    const bookDisplay = getDisplayBookTitle(body.projectState?.registry?.bookWorkingTitle);
    const prompt = buildPrompt(body);
    const isFastChatMode =
      body.mode === 'conversation' || body.mode === 'phase_summary';

    const response = await ai.models.generateContent({
      model: isFastChatMode ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: buildSystemInstruction(authorDisplay, bookDisplay),
        responseMimeType: 'application/json',
        responseSchema: getSchemaForMode(body.mode),
        ...(isFastChatMode
          ? {}
          : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Il Motore Editoriale non ha risposto. Riprova tra qualche secondo.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText);
    return NextResponse.json(parsed);
  } catch (error) {
    console.error('Errore API /api/editorial-engine:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Errore durante l’elaborazione editoriale. Riprova tra un attimo.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
