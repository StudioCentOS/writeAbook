import { NextRequest, NextResponse } from 'next/server';
import {
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import firebaseConfig from '@/firebase-applet-config.json';
import { getGeminiClient } from '@/lib/gemini';
import {
  buildKdpPublishingMetadata,
  getBookReadinessSummary,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type CoverProposal,
  type IdeaNote,
  type ProjectState,
  type StudioWebSource,
  type ToneCheckResult,
} from '@/lib/editorial';
import {
  NOTEBOOKLM_MCP_PROTOCOL_VERSION,
  NOTEBOOKLM_MCP_URL,
  buildNotebookLmWebUrl,
  buildNotebookSourcePayloads,
  extractMcpToolPayload,
  parseMcpStreamableResponse,
  type NotebookLmNotebookSummary,
  type NotebookLmSourceSummary,
} from '@/lib/notebooklmMcp';
import {
  DRIVE_API_BASE,
  DRIVE_DEFAULT_FOLDER_NAME,
  GOOGLE_FOLDER_MIME,
  escapeDriveQueryTerm,
} from '@/lib/googleDrive';
import {
  computeBookProgressPercent,
  type AgentExecutedToolStep,
  type AgentStagedProposals,
  type BookAgentResponse,
} from '@/lib/bookAgent';
import {
  checkItalianTextWithLanguageTool,
  fetchWikipediaItalianSummary,
} from '@/lib/freeEditorialTools';
import {
  FirebaseIdentityError,
  readFirebaseIdToken,
  verifyFirebaseIdToken,
} from '@/lib/server/firebaseIdentity';
import {
  BookAccessError,
  loadBookProjectState,
} from '@/lib/server/firestoreBookReader';
import {
  formatEditorialSkillsForPrompt,
  resolveEditorialSkills,
} from '@/lib/server/editorialSkills';

export const runtime = 'nodejs';

export const maxDuration = 60;

interface BookAgentRequestBody {
  instruction?: string;
  bookId?: string;
  allowExternalSync?: boolean;
  linkedNotebookName?: string;
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_book_blueprint',
    description:
      'Legge lo stato completo del libro: titolo, stile, numero parole, capitoli esistenti (e quali sono approvati/bloccati), tutti i ricordi e appunti salvati, fatti da verificare e preparazione Amazon KDP.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focusArea: {
          type: Type.STRING,
          description: 'Area su cui concentrare la lettura (es. tutto, capitoli, stile, kdp).',
        },
      },
    },
  },
  {
    name: 'stage_organized_sources_and_chapters',
    description:
      'Prepara una proposta di nuovi ricordi strutturati e/o nuovi capitoli o revisioni per il libro (rispettando al 100% i capitoli già approvati, senza mai inventare date o fatti e usando [DA CHIARIRE CON L\'AUTORE: ...] per dettagli mancanti). Tutto viene mostrato all’autore per conferma.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sourcesToAdd: {
          type: Type.ARRAY,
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
        },
        chaptersToUpsert: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              order: { type: Type.INTEGER },
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              content: { type: Type.STRING },
              status: {
                type: Type.STRING,
                enum: ['proposta', 'revisione', 'da_completare'],
              },
              missingDetails: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['order', 'title', 'summary', 'content', 'status', 'missingDetails'],
          },
        },
        nextAction: { type: Type.STRING },
      },
    },
  },
  {
    name: 'audit_style_and_quality',
    description:
      'Registra il controllo letterario su voce, naturalezza, assenza di frasi fatte e chiarezza del manoscritto attuale.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        coherence: {
          type: Type.STRING,
          enum: [
            'coerente',
            'parzialmente_coerente',
            'da_allineare',
            'stile_non_definito',
          ],
        },
        verdictLabel: { type: Type.STRING },
        shortAnalysis: { type: Type.STRING },
        gentleSuggestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['coherence', 'verdictLabel', 'shortAnalysis', 'gentleSuggestions'],
    },
  },
  {
    name: 'prepare_cover_and_kdp_package',
    description:
      'Prepara 3 proposte di copertina e il pacchetto Amazon KDP (descrizione fedele alle parole dell’autore, parole chiave e passaggi mancanti per la pubblicazione).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        coverProposals: {
          type: Type.ARRAY,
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
        },
        suggestedDescription: { type: Type.STRING },
        suggestedKeywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        missingSteps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'coverProposals',
        'suggestedDescription',
        'suggestedKeywords',
        'missingSteps',
      ],
    },
  },
  {
    name: 'notebooklm_mcp_tool',
    description:
      'Interagisce tramite protocollo MCP con Google NotebookLM: in modalità "list" legge i taccuini disponibili; in modalità "sync" sincronizza fonti e capitoli nel taccuino se autorizzato dall’utente oppure prepara la richiesta di conferma.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          enum: ['list', 'sync'],
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'google_drive_tool',
    description:
      'Controlla la cartella di backup su Google Drive ("check") o prepara l’invio completo del manoscritto, PDF KDP e copertina su Google Drive ("request_backup").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          enum: ['check', 'request_backup'],
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'verify_historical_context',
    description:
      'Usa Ricerca Google in tempo reale per verificare un contesto storico, geografico, una data pubblica o un luogo citato nei ricordi o nei capitoli dell’autore.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Domanda storica o geografica precisa in italiano da verificare tramite Google Search.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'verify_wikipedia_history',
    description:
      'Consulta gratuitamente Wikipedia in italiano per verificare città, date storiche, monumenti o eventi d’epoca citati nei ricordi.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: {
          type: Type.STRING,
          description: 'Nome della città, luogo o evento storico in italiano.',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'check_italian_spelling',
    description:
      'Esegue un controllo gratuito di ortografia e punteggiatura italiana su un testo o capitolo del libro.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: {
          type: Type.STRING,
          description: 'Testo in italiano da controllare.',
        },
      },
      required: ['text'],
    },
  },
];

async function runMcpCall<T = Record<string, unknown>>(
  accessToken: string,
  method: string,
  params: Record<string, unknown>,
  requestId: number,
  sessionId?: string | null
): Promise<{ payload: T; sessionId: string | null }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'x-goog-user-project': firebaseConfig.projectId,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;

  const res = await fetch(NOTEBOOKLM_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: requestId,
      method,
      params,
    }),
  });
  const nextSession = res.headers.get('Mcp-Session-Id') || sessionId || null;
  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`NotebookLM MCP HTTP ${res.status}: ${raw.slice(0, 180)}`);
  }
  const env = parseMcpStreamableResponse(raw);
  if (env.error) {
    throw new Error(env.error.message || 'Errore dal server NotebookLM MCP.');
  }
  if (method === 'initialize') {
    return { payload: (env.result ?? {}) as T, sessionId: nextSession };
  }
  return { payload: extractMcpToolPayload<T>(env), sessionId: nextSession };
}

async function listNotebooksViaMcp(accessToken: string) {
  const init = await runMcpCall(
    accessToken,
    'initialize',
    {
      protocolVersion: NOTEBOOKLM_MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'laboratorio-editoriale-agent', version: '1.0.0' },
    },
    1
  );
  const res = await runMcpCall<{ notebooks?: NotebookLmNotebookSummary[] }>(
    accessToken,
    'tools/call',
    { name: 'list_notebooks', arguments: {} },
    2,
    init.sessionId
  );
  return {
    notebooks: Array.isArray(res.payload.notebooks) ? res.payload.notebooks : [],
    sessionId: res.sessionId,
  };
}

async function syncBookViaMcp(
  accessToken: string,
  state: ProjectState,
  linkedNotebookName?: string
) {
  const init = await runMcpCall(
    accessToken,
    'initialize',
    {
      protocolVersion: NOTEBOOKLM_MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'laboratorio-editoriale-agent', version: '1.0.0' },
    },
    1
  );
  let sessionId = init.sessionId;
  let counter = 2;

  const listed = await runMcpCall<{ notebooks?: NotebookLmNotebookSummary[] }>(
    accessToken,
    'tools/call',
    { name: 'list_notebooks', arguments: {} },
    counter++,
    sessionId
  );
  sessionId = listed.sessionId;
  const desiredTitle = getDisplayBookTitle(state.registry.bookWorkingTitle);
  const notebooks = Array.isArray(listed.payload.notebooks)
    ? listed.payload.notebooks
    : [];

  let target =
    (linkedNotebookName
      ? notebooks.find((n) => n.name === linkedNotebookName)
      : undefined) ??
    notebooks.find(
      (n) => n.displayName?.trim().toLowerCase() === desiredTitle.toLowerCase()
    ) ??
    null;

  if (!target) {
    const created = await runMcpCall<NotebookLmNotebookSummary>(
      accessToken,
      'tools/call',
      {
        name: 'create_notebook',
        arguments: { notebook: { displayName: desiredTitle } },
      },
      counter++,
      sessionId
    );
    sessionId = created.sessionId;
    target = {
      name: created.payload.name,
      displayName: created.payload.displayName || desiredTitle,
    };
  }

  const existingSourcesRes = await runMcpCall<{ sources?: NotebookLmSourceSummary[] }>(
    accessToken,
    'tools/call',
    { name: 'list_sources', arguments: { parent: target.name } },
    counter++,
    sessionId
  );
  sessionId = existingSourcesRes.sessionId;
  const existingNames = (existingSourcesRes.payload.sources ?? []).map(
    (s) => s.displayName || ''
  );

  const payloads = buildNotebookSourcePayloads(state, existingNames).slice(0, 20);
  let createdCount = 0;
  for (const item of payloads) {
    const cr = await runMcpCall(
      accessToken,
      'tools/call',
      {
        name: 'create_source',
        arguments: {
          parent: target.name,
          source: {
            displayName: item.displayName,
            mimeType: 'text/markdown',
            textContent: { content: item.markdownContent },
          },
        },
      },
      counter++,
      sessionId
    );
    sessionId = cr.sessionId;
    createdCount += 1;
  }

  return {
    notebookName: target.name,
    displayName: target.displayName || desiredTitle,
    notebookUrl: buildNotebookLmWebUrl(target.name),
    createdCount,
    totalSourcesCount: existingNames.length + createdCount,
  };
}

async function checkGoogleDriveFolder(accessToken: string) {
  const q = `name = '${escapeDriveQueryTerm(
    DRIVE_DEFAULT_FOLDER_NAME
  )}' and mimeType = '${GOOGLE_FOLDER_MIME}' and trashed = false`;
  const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(
    q
  )}&fields=${encodeURIComponent('files(id,name,webViewLink)')}&pageSize=5`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Drive HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  };
  return data.files?.[0] ?? null;
}

export async function POST(req: NextRequest) {
  try {
    const firebaseIdToken = readFirebaseIdToken(req.headers);
    if (!firebaseIdToken) {
      return NextResponse.json(
        { error: 'Sessione dell’app non disponibile. Accedi di nuovo per continuare.' },
        { status: 401 }
      );
    }
    const identity = await verifyFirebaseIdToken(firebaseIdToken);

    const authHeader = req.headers.get('Authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const googleAccessToken = match?.[1]?.trim() || null;

    const rawBody = (await req.json()) as unknown;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Corpo della richiesta non valido.' }, { status: 400 });
    }
    const body = rawBody as BookAgentRequestBody;
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
    const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';

    if (!instruction || instruction.length > 6_000) {
      return NextResponse.json(
        { error: 'Inserisci una richiesta valida, entro 6.000 caratteri.' },
        { status: 400 }
      );
    }
    if (!bookId) {
      return NextResponse.json(
        { error: 'Seleziona il libro su cui deve lavorare l’agente.' },
        { status: 400 }
      );
    }

    const state = await loadBookProjectState(bookId, firebaseIdToken, identity);

    const authorDisplay = getDisplayAuthorName(state.registry.authorName);
    const bookDisplay = getDisplayBookTitle(state.registry.bookWorkingTitle);
    const allowExternalSync = Boolean(body.allowExternalSync);

    const executedSteps: AgentExecutedToolStep[] = [];
    const stagedProposals: AgentStagedProposals = {
      sourcesToAdd: [],
      chaptersToUpsert: [],
      coverProposals: [],
    };
    let notebookLmSyncResult: BookAgentResponse['notebookLmSyncResult'] | undefined;
    const collectedWebSources: StudioWebSource[] = [];
    const activeSkills = resolveEditorialSkills(instruction);
    const skillsInstruction = formatEditorialSkillsForPrompt(activeSkills);

    const systemInstruction = `Sei l'Agente Regista Interno del "Laboratorio Editoriale" per il libro "${bookDisplay}" (autore: ${authorDisplay}).
Hai a disposizione strumenti reali di ispezione del libro, proposta editoriale, ricerca storica, controllo qualità, preparazione KDP, Google NotebookLM MCP e Google Drive.

SKILL ATTIVE PER QUESTA RICHIESTA:
${skillsInstruction}

COME DEVI LAVORARE:
1. Chiama PRIMA \`inspect_book_blueprint\` per vedere esattamente cosa esiste già nel libro, quanti ricordi ci sono e quali capitoli sono "approvata" (IMMODIFICABILI).
2. Poi chiama gli strumenti necessari per soddisfare tutta la richiesta dell'autore in autonomia (puoi chiamare più strumenti in sequenza prima di rispondere!). Se l'autore chiede verifiche storiche o contesto di luoghi/epoche, chiama \`verify_historical_context\`.
3. REGOLE HUMAN-FIRST E VERITÀ:
   - Non inventare mai date, nomi, luoghi o fatti assenti dalle fonti dell'autore: usa "[DA CHIARIRE CON L'AUTORE: ...]" nei testi se manca un dettaglio.
   - Non modificare mai i capitoli già marcati "approvata".
   - Quando proponi nuovi capitoli o riscritture, scrivi prosa italiana ricca, viva e concreta, mai riassuntini generici o frasi fatte.
   - Rispondi alla fine in italiano semplicissimo, caldo e paziente (adatto a un autore adulto che vuole capire subito cosa hai preparato e cosa confermare con un tocco).`;

    const contents: Content[] = [
      {
        role: 'user',
        parts: [
          {
            text: `Richiesta dell'autore: "${instruction}"
Autorizzazione invio immediato verso Google Drive / NotebookLM: ${allowExternalSync ? 'SÌ' : 'NO (chiedi conferma finale all’autore)'}
Collegamento Google attivo: ${googleAccessToken ? 'SÌ' : 'NO'}`,
          },
        ],
      },
    ];

    const ai = getGeminiClient();
    let finalReplyText = '';

    for (let turn = 0; turn < 6; turn += 1) {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });

      const candidateContent = response.candidates?.[0]?.content;
      const calls = response.functionCalls ?? [];

      if (calls.length === 0) {
        finalReplyText = (response.text ?? '').trim();
        break;
      }

      if (candidateContent) {
        contents.push(candidateContent);
      }

      const functionResponsesParts: NonNullable<Content['parts']> = [];

      for (const call of calls) {
        const callName = call.name ?? 'unknown_tool';
        const args = (call.args ?? {}) as Record<string, unknown>;
        let toolOutput: Record<string, unknown> = { ok: true };

        if (callName === 'inspect_book_blueprint') {
          const readiness = getBookReadinessSummary(state);
          const readinessPercent = computeBookProgressPercent(readiness);
          const approvedTitles = state.chapters
            .filter((c) => c.status === 'approvata')
            .map((c) => `${c.order}. ${c.title} [APPROVATO - NON MODIFICARE]`);

          executedSteps.push({
            id: `step_${executedSteps.length + 1}`,
            toolName: callName,
            labelItalian: 'Lettura completa del libro e dei ricordi',
            status: 'done',
            detail: `${state.ideas.length} ricordi, ${state.chapters.length} capitoli, avanzamento stimato al ${readinessPercent}%.`,
          });

          toolOutput = {
            bookTitle: bookDisplay,
            authorName: authorDisplay,
            currentPhase: state.currentPhase,
            styleGuidelines: state.registry.styleGuidelines || state.registry.genreAndTone,
            targetReaders: state.registry.targetReaders,
            readiness,
            approvedChaptersLocked: approvedTitles,
            editableChapters: state.chapters
              .filter((c) => c.status !== 'approvata')
              .map((c) => ({
                id: c.id,
                order: c.order,
                title: c.title,
                status: c.status,
                summary: c.summary,
                missingDetails: c.missingDetails,
              })),
            savedIdeas: state.ideas.slice(-30).map((i) => ({
              id: i.id,
              title: i.title,
              category: i.category,
              factType: i.factType,
              content: i.content.slice(0, 700),
            })),
            recentUserMessages: state.messages
              .filter((m) => m.role === 'user')
              .slice(-10)
              .map((m) => m.content.slice(0, 400)),
            itemsToVerify: state.registry.itemsToVerify,
          };
        } else if (callName === 'stage_organized_sources_and_chapters') {
          const rawSources = Array.isArray(args.sourcesToAdd)
            ? (args.sourcesToAdd as AgentStagedProposals['sourcesToAdd'])
            : [];
          const rawChapters = Array.isArray(args.chaptersToUpsert)
            ? (args.chaptersToUpsert as AgentStagedProposals['chaptersToUpsert'])
            : [];

          const approvedIds = new Set(
            state.chapters.filter((c) => c.status === 'approvata').map((c) => c.id)
          );
          const approvedTitles = new Set(
            state.chapters
              .filter((c) => c.status === 'approvata')
              .map((c) => c.title.trim().toLowerCase())
          );

          const safeChapters = rawChapters.filter(
            (c) =>
              !(c.id && approvedIds.has(c.id)) &&
              !approvedTitles.has((c.title || '').trim().toLowerCase())
          );

          stagedProposals.sourcesToAdd = [
            ...stagedProposals.sourcesToAdd,
            ...rawSources,
          ];
          stagedProposals.chaptersToUpsert = [
            ...stagedProposals.chaptersToUpsert,
            ...safeChapters,
          ];
          if (typeof args.nextAction === 'string' && args.nextAction.trim()) {
            stagedProposals.registryPatch = {
              ...(stagedProposals.registryPatch ?? {}),
              nextAction: args.nextAction.trim().slice(0, 500),
            };
          }

          executedSteps.push({
            id: `step_${executedSteps.length + 1}`,
            toolName: callName,
            labelItalian: 'Riordino ricordi e bozze capitoli',
            status: 'needs_confirmation',
            detail: `Preparati ${rawSources.length} ricordi e ${safeChapters.length} capitoli in attesa della tua conferma.`,
          });

          toolOutput = {
            stagedSourcesCount: rawSources.length,
            stagedChaptersCount: safeChapters.length,
            skippedLockedApprovedChapters: rawChapters.length - safeChapters.length,
          };
        } else if (callName === 'audit_style_and_quality') {
          const validCoherence =
            args.coherence === 'coerente' ||
            args.coherence === 'parzialmente_coerente' ||
            args.coherence === 'da_allineare' ||
            args.coherence === 'stile_non_definito'
              ? args.coherence
              : 'parzialmente_coerente';

          const audit: ToneCheckResult = {
            coherence: validCoherence,
            verdictLabel: String(args.verdictLabel || 'Stile controllato'),
            shortAnalysis: String(args.shortAnalysis || ''),
            gentleSuggestions: Array.isArray(args.gentleSuggestions)
              ? args.gentleSuggestions.map(String)
              : [],
            analyzedCount: state.chapters.length + state.ideas.length,
            usedPhase4Style: Boolean(
              state.registry.styleGuidelines?.trim() ||
                state.registry.genreAndTone?.trim()
            ),
            checkedAt: new Date().toISOString(),
          };
          stagedProposals.toneAudit = audit;

          executedSteps.push({
            id: `step_${executedSteps.length + 1}`,
            toolName: callName,
            labelItalian: 'Controllo stile, voce e anti-frasi fatte',
            status: 'done',
            detail: `${audit.verdictLabel}: ${audit.shortAnalysis.slice(0, 120)}`,
          });

          toolOutput = { ok: true, coherence: audit.coherence };
        } else if (callName === 'prepare_cover_and_kdp_package') {
          const covers = Array.isArray(args.coverProposals)
            ? (args.coverProposals as CoverProposal[])
            : [];
          const readiness = getBookReadinessSummary(state);
          const readyPercent = computeBookProgressPercent(readiness);
          const kdpBase = buildKdpPublishingMetadata(state);
          const suggestedDescription = String(
            args.suggestedDescription || kdpBase.description
          );
          const suggestedKeywords = Array.isArray(args.suggestedKeywords)
            ? args.suggestedKeywords.map(String).slice(0, 7)
            : [];
          const missingSteps = Array.isArray(args.missingSteps)
            ? args.missingSteps.map(String)
            : [];

          stagedProposals.coverProposals = covers;
          stagedProposals.kdpChecklist = {
            readyPercent,
            missingSteps,
            suggestedDescription,
            suggestedKeywords,
          };
          if (covers.length > 0) {
            stagedProposals.registryPatch = {
              ...(stagedProposals.registryPatch ?? {}),
              bookWorkingTitle: covers[0].title,
              bookSubtitle: covers[0].subtitle,
              coverTagline: covers[0].tagline,
              coverTheme: covers[0].coverTheme,
              coverMotif: covers[0].coverMotif,
            };
          }

          executedSteps.push({
            id: `step_${executedSteps.length + 1}`,
            toolName: callName,
            labelItalian: 'Preparazione copertine e scheda Amazon KDP',
            status: 'needs_confirmation',
            detail: `Create ${covers.length} proposte di copertina e ${suggestedKeywords.length} parole chiave KDP.`,
          });

          toolOutput = {
            coversCount: covers.length,
            kdpReadyPercent: readyPercent,
          };
        } else if (callName === 'notebooklm_mcp_tool') {
          const mode = args.mode === 'sync' ? 'sync' : 'list';
          if (!googleAccessToken) {
            stagedProposals.requiresExternalSyncConfirmation = {
              ...(stagedProposals.requiresExternalSyncConfirmation ?? {
                notebookLm: false,
                googleDrive: false,
              }),
              notebookLm: true,
            };
            executedSteps.push({
              id: `step_${executedSteps.length + 1}`,
              toolName: callName,
              labelItalian: 'Google NotebookLM (MCP)',
              status: 'needs_google_auth',
              detail:
                'Serve collegare Google con un tocco prima di leggere o aggiornare il taccuino NotebookLM.',
            });
            toolOutput = { needsGoogleAuth: true };
          } else if (mode === 'list') {
            try {
              const resList = await listNotebooksViaMcp(googleAccessToken);
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Controllo taccuini su Google NotebookLM (MCP)',
                status: 'done',
                detail: `Trovati ${resList.notebooks.length} taccuini collegati su Google NotebookLM.`,
              });
              toolOutput = {
                notebooks: resList.notebooks.slice(0, 10),
              };
            } catch (err) {
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Controllo taccuini su Google NotebookLM (MCP)',
                status: 'needs_google_auth',
                detail:
                  err instanceof Error
                    ? err.message
                    : 'Permesso Google scaduto, ricollega con un tocco.',
              });
              toolOutput = {
                error: err instanceof Error ? err.message : 'MCP error',
              };
            }
          } else if (!allowExternalSync) {
            stagedProposals.requiresExternalSyncConfirmation = {
              ...(stagedProposals.requiresExternalSyncConfirmation ?? {
                notebookLm: false,
                googleDrive: false,
              }),
              notebookLm: true,
            };
            executedSteps.push({
              id: `step_${executedSteps.length + 1}`,
              toolName: callName,
              labelItalian: 'Invio a Google NotebookLM (MCP)',
              status: 'needs_confirmation',
              detail: 'Pronto per inviare fonti e capitoli dopo la tua conferma.',
            });
            toolOutput = { awaitingUserConfirmation: true };
          } else {
            try {
              notebookLmSyncResult = await syncBookViaMcp(
                googleAccessToken,
                state,
                typeof body.linkedNotebookName === 'string'
                  ? body.linkedNotebookName.trim().slice(0, 256)
                  : undefined
              );
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Sincronizzato con Google NotebookLM (MCP)',
                status: 'done',
                detail: `Aggiornato taccuino «${notebookLmSyncResult.displayName}» (${notebookLmSyncResult.totalSourcesCount} fonti).`,
              });
              toolOutput = { synced: true, ...notebookLmSyncResult };
            } catch (err) {
              stagedProposals.requiresExternalSyncConfirmation = {
                ...(stagedProposals.requiresExternalSyncConfirmation ?? {
                  notebookLm: false,
                  googleDrive: false,
                }),
                notebookLm: true,
              };
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Invio a Google NotebookLM (MCP)',
                status: 'needs_google_auth',
                detail:
                  err instanceof Error ? err.message : 'Errore invio NotebookLM.',
              });
              toolOutput = { error: String(err) };
            }
          }
        } else if (callName === 'google_drive_tool') {
          const mode = args.mode === 'request_backup' ? 'request_backup' : 'check';
          if (!googleAccessToken) {
            stagedProposals.requiresExternalSyncConfirmation = {
              ...(stagedProposals.requiresExternalSyncConfirmation ?? {
                notebookLm: false,
                googleDrive: false,
              }),
              googleDrive: true,
            };
            executedSteps.push({
              id: `step_${executedSteps.length + 1}`,
              toolName: callName,
              labelItalian: 'Google Drive (Copia di sicurezza)',
              status: 'needs_google_auth',
              detail:
                'Serve collegare Google con un tocco prima di salvare nella cartella Drive.',
            });
            toolOutput = { needsGoogleAuth: true };
          } else if (mode === 'check') {
            try {
              const folder = await checkGoogleDriveFolder(googleAccessToken);
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Controllo cartella Google Drive',
                status: 'done',
                detail: folder
                  ? `Cartella trovata su Drive: «${folder.name}».`
                  : 'Cartella pronta per essere creata al prossimo salvataggio.',
              });
              toolOutput = { folder };
            } catch (err) {
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Controllo cartella Google Drive',
                status: 'needs_google_auth',
                detail:
                  err instanceof Error
                    ? err.message
                    : 'Permesso Google Drive da rinnovare.',
              });
              toolOutput = { error: String(err) };
            }
          } else {
            stagedProposals.requiresExternalSyncConfirmation = {
              ...(stagedProposals.requiresExternalSyncConfirmation ?? {
                notebookLm: false,
                googleDrive: false,
              }),
              googleDrive: true,
            };
            executedSteps.push({
              id: `step_${executedSteps.length + 1}`,
              toolName: callName,
              labelItalian: 'Backup su Google Drive (Doc, PDF KDP, Copertina)',
              status: 'needs_confirmation',
              detail:
                'Pacchetto pronto per essere salvato su Google Drive appena confermi.',
            });
            toolOutput = { readyForClientConfirmedBackup: true };
          }
        } else if (callName === 'verify_historical_context') {
          const query = String(args.query || '').trim();
          if (!query) {
            toolOutput = { error: 'Query storica vuota.' };
          } else {
            try {
              const searchRes = await ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: `Verifica con Ricerca Google in modo sintetico e rigoroso in italiano (max 150 parole): ${query}`,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              });
              const chunks = searchRes.candidates?.[0]?.groundingMetadata
                ?.groundingChunks as
                | Array<{ web?: { uri?: string; title?: string } }>
                | undefined;
              const seenUris = new Set(collectedWebSources.map((s) => s.uri));
              const foundSources: StudioWebSource[] = [];
              for (const chunk of chunks ?? []) {
                const uri = chunk?.web?.uri?.trim();
                if (!uri || seenUris.has(uri)) continue;
                seenUris.add(uri);
                const item = {
                  uri,
                  title: chunk.web?.title?.trim() || uri,
                };
                collectedWebSources.push(item);
                foundSources.push(item);
              }
              const verificationSummary = (searchRes.text ?? '').trim();
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Verifica storica su Ricerca Google',
                status: 'done',
                detail: `${query.slice(0, 90)}${foundSources.length > 0 ? ` (${foundSources.length} fonti web)` : ''}`,
              });
              toolOutput = {
                summary: verificationSummary,
                sourcesCount: foundSources.length,
              };
            } catch (searchErr) {
              executedSteps.push({
                id: `step_${executedSteps.length + 1}`,
                toolName: callName,
                labelItalian: 'Verifica storica su Ricerca Google',
                status: 'skipped',
                detail: 'Ricerca web non disponibile al momento.',
              });
                toolOutput = {
                  error: searchErr instanceof Error ? searchErr.message : 'Errore ricerca Google.',
                };
              }
            }
          } else if (callName === 'verify_wikipedia_history') {
            const topic = String(args.topic || '').trim();
            if (!topic) {
              toolOutput = { error: 'Argomento Wikipedia vuoto.' };
            } else {
              try {
                const insight = await fetchWikipediaItalianSummary(topic);
                if (insight) {
                  collectedWebSources.push({
                    uri: insight.url,
                    title: `Wikipedia · ${insight.title}`,
                  });
                  executedSteps.push({
                    id: `step_${executedSteps.length + 1}`,
                    toolName: callName,
                    labelItalian: 'Verifica storica su Wikipedia Italia',
                    status: 'done',
                    detail: `${insight.title}`,
                  });
                  toolOutput = {
                    title: insight.title,
                    extract: insight.extract,
                    url: insight.url,
                  };
                } else {
                  executedSteps.push({
                    id: `step_${executedSteps.length + 1}`,
                    toolName: callName,
                    labelItalian: 'Verifica storica su Wikipedia Italia',
                    status: 'skipped',
                    detail: `Nessuna voce trovata per «${topic}».`,
                  });
                  toolOutput = { found: false };
                }
              } catch {
                toolOutput = { error: 'Wikipedia non raggiungibile al momento.' };
              }
            }
          } else if (callName === 'check_italian_spelling') {
            const targetText = String(args.text || '').trim();
            if (!targetText) {
              toolOutput = { issues: [] };
            } else {
              try {
                const issues = await checkItalianTextWithLanguageTool(targetText);
                executedSteps.push({
                  id: `step_${executedSteps.length + 1}`,
                  toolName: callName,
                  labelItalian: 'Controllo ortografia e punteggiatura italiana',
                  status: 'done',
                  detail:
                    issues.length === 0
                      ? 'Nessun refuso evidente trovato.'
                      : `Trovati ${issues.length} suggerimenti di punteggiatura o ortografia.`,
                });
                toolOutput = {
                  issuesCount: issues.length,
                  issues: issues.slice(0, 10),
                };
              } catch {
                toolOutput = { error: 'Correttore bozze occupato al momento.' };
              }
            }
          }

        functionResponsesParts.push({
          functionResponse: {
            id: call.id,
            name: callName,
            response: toolOutput,
          },
        });
      }

      contents.push({
        role: 'user',
        parts: functionResponsesParts,
      });
    }

    if (!finalReplyText) {
      finalReplyText =
        'Ho controllato il tuo libro e preparato tutte le proposte qui sotto. Tocca il pulsante verde per confermare cosa applicare.';
    }

    const payload: BookAgentResponse = {
      reply: finalReplyText,
      executedSteps,
      proposals: stagedProposals,
      webSources:
        collectedWebSources.length > 0 ? collectedWebSources.slice(0, 8) : undefined,
      notebookLmSyncResult,
    };

    return NextResponse.json(payload);
  } catch (error) {
    if (error instanceof FirebaseIdentityError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof BookAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Errore API /api/book-agent:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'L’Agente del Libro non ha potuto completare l’operazione.',
      },
      { status: 500 }
    );
  }
}
