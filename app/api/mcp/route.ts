import { NextRequest, NextResponse } from 'next/server';
import {
  buildProjectExportText,
  getBookReadinessSummary,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type IdeaNote,
} from '@/lib/editorial';
import { requireFirebaseUser, loadBookProjectState } from '@/lib/firebaseServer';
import { getSecurityFailure } from '@/lib/accessPolicy';

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const BOOK_MCP_TOOLS = [
  {
    name: 'get_book_overview',
    description:
      'Restituisce titolo, autore, scopo, obiettivi, statistiche di lettura e lista dei capitoli del libro passato nel contesto.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string' } },
      required: ['bookId'],
    },
  },
  {
    name: 'list_chapters',
    description:
      'Elenca tutti i capitoli del libro con numero, titolo, stato editoriale, riassunto e conteggio parole.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string' } },
      required: ['bookId'],
    },
  },
  {
    name: 'read_chapter',
    description:
      'Legge il testo completo di un singolo capitolo cercandolo per numero d’ordine (chapterNumber) o identificativo (chapterId).',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string' },
        chapterNumber: { type: 'integer' },
        chapterId: { type: 'string' },
      },
      required: ['bookId'],
    },
  },
  {
    name: 'search_memories',
    description:
      'Cerca tra tutti gli appunti e ricordi del libro in base a una parola chiave o tema.',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string' },
        query: { type: 'string' },
      },
      required: ['bookId', 'query'],
    },
  },
  {
    name: 'add_voice_note',
    description:
      'Prepara e valida un nuovo appunto o ricordo vocale formattato per Il Mio Libro, pronto da importare o salvare nel progetto.',
    inputSchema: {
      type: 'object',
      properties: {
        bookId: { type: 'string' },
        title: { type: 'string' },
        content: { type: 'string' },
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
    name: 'export_manuscript_markdown',
    description:
      'Esporta il manoscritto completo del libro in formato Markdown pulito e leggibile.',
    inputSchema: {
      type: 'object',
      properties: { bookId: { type: 'string' } },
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

function jsonRpcError(
  id: string | number | null | undefined,
  code: number,
  message: string
) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code, message },
    },
    { status: 400 }
  );
}

export async function GET() {
  return NextResponse.json({
    name: 'il-mio-libro-mcp',
    version: '1.1.0',
    protocolVersion: '2025-03-26',
    transport: 'streamable-http',
    tools: BOOK_MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const identity = await requireFirebaseUser(req);
    const rpc = (await req.json()) as JsonRpcRequest;
    const id = rpc.id;
    const method = rpc.method;
    const params = (rpc.params || {}) as Record<string, unknown>;

    if (method === 'initialize') {
      return jsonRpcSuccess(id, {
        protocolVersion: '2025-03-26',
        serverInfo: {
          name: 'il-mio-libro-mcp',
          version: '1.1.0',
        },
        capabilities: {
          tools: { listChanged: false },
        },
      });
    }

    if (method === 'tools/list') {
      return jsonRpcSuccess(id, { tools: BOOK_MCP_TOOLS });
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
      const state = await loadBookProjectState(identity, args.bookId);

      if (toolName === 'get_book_overview') {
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
        const chapters = [...state.chapters].sort((a, b) => a.order - b.order);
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
        const found = args.chapterId
          ? chapters.find((c) => c.id === args.chapterId)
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
        const q = (args.query || '').trim().toLowerCase();
        const ideas = state.ideas || [];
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
        const cleanTitle = (args.title || '').trim().slice(0, 200);
        const cleanContent = (args.content || '').trim().slice(0, 15000);
        if (!cleanTitle || !cleanContent) {
          return jsonRpcError(id, -32602, 'Titolo e contenuto sono obbligatori per add_voice_note.');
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

      if (toolName === 'export_manuscript_markdown') {
        const md = buildProjectExportText(state, 'md');
        return jsonRpcSuccess(id, {
          content: [{ type: 'text', text: md }],
        });
      }

      return jsonRpcError(id, -32601, `Strumento sconosciuto: ${toolName}`);
    }

    return jsonRpcError(id, -32601, `Metodo MCP non supportato: ${String(method)}`);
  } catch (error) {
    const securityFailure = getSecurityFailure(error);
    if (securityFailure) {
      return NextResponse.json(
        { jsonrpc: '2.0', id: null, error: { code: -32001, message: securityFailure.message } },
        { status: securityFailure.status }
      );
    }
    return jsonRpcError(
      null,
      -32700,
      error instanceof Error ? error.message : 'Richiesta JSON-RPC non valida.'
    );
  }
}
