import { NextRequest, NextResponse } from 'next/server';
import {
  buildProjectExportText,
  getBookReadinessSummary,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type IdeaNote,
} from '@/lib/editorial';
import {
  FirebaseIdentityError,
  readFirebaseIdToken,
  verifyFirebaseIdToken,
} from '@/lib/server/firebaseIdentity';
import {
  BookAccessError,
  loadBookProjectState,
} from '@/lib/server/firestoreBookReader';
import { listEditorialSkills } from '@/lib/server/editorialSkills';
import { buildBookResources, readBookResource } from '@/lib/server/bookMcpResources';

export const runtime = 'nodejs';

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const BOOK_MCP_TOOLS = [
  {
    name: 'get_book_overview',
    description: 'Legge il riepilogo del libro autenticato. Richiede un Firebase ID token e bookId.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string', minLength: 1, maxLength: 128 } },
      required: ['bookId'],
    },
  },
  {
    name: 'list_chapters',
    description: 'Elenca i capitoli del libro autenticato. Richiede un Firebase ID token e bookId.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string', minLength: 1, maxLength: 128 } },
      required: ['bookId'],
    },
  },
  {
    name: 'read_chapter',
    description: 'Legge un capitolo del libro autenticato tramite numero o identificativo.',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string', minLength: 1, maxLength: 128 },
        chapterNumber: { type: 'integer', minimum: 1, maximum: 100 },
        chapterId: { type: 'string', minLength: 1, maxLength: 128 },
      },
      required: ['bookId'],
    },
  },
  {
    name: 'search_memories',
    description: 'Cerca ricordi e appunti del libro autenticato.',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string', minLength: 1, maxLength: 128 },
        query: { type: 'string', maxLength: 500 },
      },
      required: ['bookId', 'query'],
    },
  },
  {
    name: 'add_voice_note',
    description: 'Prepara una proposta di appunto. Non scrive direttamente nel libro: il salvataggio richiede la conferma del proprietario.',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string', minLength: 1, maxLength: 128 },
        title: { type: 'string', maxLength: 200 },
        content: { type: 'string', maxLength: 15000 },
        category: {
          type: 'string',
          enum: ['ricordo', 'idea', 'episodio', 'persona', 'materiale', 'da_verificare'],
        },
        factType: {
          type: 'string',
          enum: ['fatto_reale', 'ricordo_personale', 'opinione', 'ricostruzione', 'da_verificare'],
        },
      },
      required: ['bookId', 'title', 'content'],
    },
  },
  {
    name: 'list_editorial_skills',
    description: 'Elenca le skill editoriali effettivamente attive nel runtime di WriteAbook.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string', minLength: 1, maxLength: 128 } },
      required: ['bookId'],
    },
  },
  {
    name: 'export_manuscript_markdown',
    description: 'Esporta in Markdown il manoscritto corrente del libro autenticato.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string', minLength: 1, maxLength: 128 } },
      required: ['bookId'],
    },
  },
];

function jsonRpcSuccess(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json({
    jsonrpc: '2.0',
    id: id ?? null,
    result,
  });
}

async function loadAuthenticatedMcpBookState(
  request: NextRequest,
  rawBookId: unknown
) {
  const firebaseIdToken = readFirebaseIdToken(request.headers, 'authorization');
  if (!firebaseIdToken) {
    throw new FirebaseIdentityError(
      'Autenticazione richiesta: invia un Firebase ID token nell’header Authorization.',
      401
    );
  }
  if (typeof rawBookId !== 'string' || !rawBookId.trim() || rawBookId.length > 128) {
    throw new BookAccessError('Identificativo del libro mancante o non valido.', 400);
  }
  const identity = await verifyFirebaseIdToken(firebaseIdToken);
  const state = await loadBookProjectState(rawBookId.trim(), firebaseIdToken, identity);
  return state;
}

function jsonRpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  httpStatus = 400
) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code, message },
    },
    { status: httpStatus }
  );
}

export async function GET() {
  return NextResponse.json({
    name: 'il-mio-libro-mcp',
    version: '1.2.0',
    protocolVersion: '2025-03-26',
    capabilities: { tools: true, resources: true },
    transport: 'streamable-http',
    tools: BOOK_MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const rpc = (await req.json()) as JsonRpcRequest;
    const id = rpc.id;
    const method = rpc.method;
    const params = (rpc.params || {}) as Record<string, unknown>;

    if (typeof method !== 'string' || !method) {
      return jsonRpcError(rpc.id, -32600, 'Richiesta JSON-RPC non valida.');
    }

    if (method.startsWith('notifications/')) {
      return new NextResponse(null, { status: 202 });
    }

    if (method === 'ping') {
      return jsonRpcSuccess(rpc.id, {});
    }

    if (method === 'initialize') {
      return jsonRpcSuccess(id, {
        protocolVersion: '2025-03-26',
        serverInfo: {
          name: 'il-mio-libro-mcp',
          version: '1.2.0',
        },
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false },
        },
      });
    }

    if (method === 'tools/list') {
      return jsonRpcSuccess(id, { tools: BOOK_MCP_TOOLS });
    }

    if (method === 'resources/list') {
      const bookId =
        req.nextUrl.searchParams.get('bookId') ||
        (typeof params.bookId === 'string' ? params.bookId : '');
      const state = await loadAuthenticatedMcpBookState(req, bookId);
      return jsonRpcSuccess(id, { resources: buildBookResources(state) });
    }

    if (method === 'resources/read') {
      const bookId =
        req.nextUrl.searchParams.get('bookId') ||
        (typeof params.bookId === 'string' ? params.bookId : '');
      const state = await loadAuthenticatedMcpBookState(req, bookId);
      const uri = typeof params.uri === 'string' ? params.uri : '';
      const content = readBookResource(state, uri);
      if (content === null) {
        return jsonRpcError(
          id,
          -32004,
          'Risorsa non trovata o non appartenente al libro autorizzato.',
          404
        );
      }
      return jsonRpcSuccess(id, {
        contents: [{ uri, mimeType: 'text/markdown', text: content }],
      });
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const args = (params.arguments || {}) as {
        bookId?: string;
        query?: string;
        chapterNumber?: number;
        chapterId?: string;
        title?: string;
        content?: string;
        category?: IdeaNote['category'];
        factType?: IdeaNote['factType'];
      };

      const firebaseIdToken = readFirebaseIdToken(req.headers, 'authorization');
      if (!firebaseIdToken) {
        return jsonRpcError(
          id,
          -32001,
          'Autenticazione richiesta: invia un Firebase ID token nell’header Authorization.',
          401
        );
      }

      const identity = await verifyFirebaseIdToken(firebaseIdToken);
      const bookId = typeof args.bookId === 'string' ? args.bookId : '';
      const state = await loadBookProjectState(bookId, firebaseIdToken, identity);

      if (toolName === 'get_book_overview') {
        if (!state) {
          return jsonRpcSuccess(id, {
            content: [
              {
                type: 'text',
                text: 'Libro non disponibile nel contesto autenticato.',
              },
            ],
          });
        }
        const summary = getBookReadinessSummary(state);
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  title: getDisplayBookTitle(state.registry.bookWorkingTitle),
                  author: getDisplayAuthorName(state.registry.authorName),
                  purpose: state.registry.bookMeaning || state.registry.bookConcept || '',
                  goals: state.registry.writingGoals || '',
                  readiness: summary,
                  chapters: state.chapters.map((c) => ({
                    id: c.id,
                    order: c.order,
                    title: c.title,
                    status: c.status,
                  })),
                },
                null,
                2
              ),
            },
          ],
        });
      }

      if (toolName === 'list_chapters') {
        const chapters = [...(state?.chapters || [])].sort((a, b) => a.order - b.order);
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                chapters.map((c) => ({
                  id: c.id,
                  order: c.order,
                  title: c.title,
                  status: c.status,
                  summary: c.summary,
                  wordCount: c.content.trim() ? c.content.trim().split(/\s+/).length : 0,
                })),
                null,
                2
              ),
            },
          ],
        });
      }

      if (toolName === 'read_chapter') {
        const chapters = [...(state?.chapters || [])].sort((a, b) => a.order - b.order);
        const chapterId = typeof args.chapterId === 'string' ? args.chapterId : '';
        const found = chapterId
          ? chapters.find((c) => c.id === chapterId)
          : typeof args.chapterNumber === 'number'
            ? chapters.find((c) => c.order === args.chapterNumber)
            : chapters[0];
        if (!found) {
          return jsonRpcSuccess(id, {
            content: [{ type: 'text', text: 'Capitolo non trovato nel progetto fornito.' }],
          });
        }
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: `# Capitolo ${found.order}: ${found.title}\n\n${
                found.summary ? `_${found.summary}_\n\n` : ''
              }${found.content || '(Capitolo ancora vuoto)'}`,
            },
          ],
        });
      }

      if (toolName === 'search_memories') {
        const q = (typeof args.query === 'string' ? args.query : '').trim().toLowerCase();
        const ideas = state?.ideas || [];
        const matched = q
          ? ideas.filter(
              (item) =>
                item.title.toLowerCase().includes(q) ||
                item.content.toLowerCase().includes(q)
            )
          : ideas;
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(matched.slice(0, 20), null, 2),
            },
          ],
        });
      }

      if (toolName === 'add_voice_note') {
        const cleanTitle = (typeof args.title === 'string' ? args.title : '').trim().slice(0, 200);
        const cleanContent = (typeof args.content === 'string' ? args.content : '').trim().slice(0, 15000);
        const allowedCategories: IdeaNote['category'][] = [
          'ricordo',
          'idea',
          'episodio',
          'persona',
          'materiale',
          'da_verificare',
        ];
        const allowedFactTypes: IdeaNote['factType'][] = [
          'fatto_reale',
          'ricordo_personale',
          'opinione',
          'ricostruzione',
          'da_verificare',
        ];
        if (
          !cleanTitle ||
          !cleanContent ||
          (args.category !== undefined && !allowedCategories.includes(args.category)) ||
          (args.factType !== undefined && !allowedFactTypes.includes(args.factType))
        ) {
          return jsonRpcError(id, -32602, 'Titolo, contenuto, categoria o tipo di fatto non validi per add_voice_note.');
        }
        const note: IdeaNote = {
          id: `src_mcp_${Date.now()}`,
          title: cleanTitle,
          content: cleanContent,
          category: args.category || 'ricordo',
          factType: args.factType || 'ricordo_personale',
          createdAt: new Date().toISOString(),
        };
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  status: 'ready_to_import',
                  message: `Nota "${note.title}" pronta per il libro.`,
                  note,
                },
                null,
                2
              ),
            },
          ],
        });
      }

      if (toolName === 'list_editorial_skills') {
        return jsonRpcSuccess(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(listEditorialSkills(), null, 2),
            },
          ],
        });
      }

      if (toolName === 'export_manuscript_markdown') {
        const md = state
          ? buildProjectExportText(state, 'md')
          : '# Il Mio Libro\n\nNessun stato fornito.';
        return jsonRpcSuccess(id, {
          content: [{ type: 'text', text: md }],
        });
      }

      return jsonRpcError(id, -32601, `Strumento sconosciuto: ${toolName}`);
    }

    return jsonRpcError(id, -32601, `Metodo MCP non supportato: ${String(method)}`);
  } catch (error) {
    if (error instanceof FirebaseIdentityError) {
      return jsonRpcError(null, -32001, error.message, error.status);
    }
    if (error instanceof BookAccessError) {
      return jsonRpcError(null, -32004, error.message, error.status);
    }
    return jsonRpcError(
      null,
      -32700,
      error instanceof Error ? error.message : 'Richiesta JSON-RPC non valida.'
    );
  }
}
