import { NextRequest, NextResponse } from 'next/server';
import {
  buildProjectExportText,
  getBookReadinessSummary,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ProjectState,
} from '@/lib/editorial';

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
      properties: {
        projectState: {
          type: 'object',
          description: 'Stato esportato del libro corrente (opzionale).',
        },
      },
    },
  },
  {
    name: 'search_memories',
    description:
      'Cerca tra tutti gli appunti e ricordi del libro in base a una parola chiave o tema.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        projectState: { type: 'object' },
      },
      required: ['query'],
    },
  },
  {
    name: 'export_manuscript_markdown',
    description:
      'Esporta il manoscritto completo del libro in formato Markdown pulito e leggibile.',
    inputSchema: {
      type: 'object',
      properties: {
        projectState: { type: 'object' },
      },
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
    version: '1.0.0',
    protocolVersion: '2025-03-26',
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

    if (method === 'initialize') {
      return jsonRpcSuccess(id, {
        protocolVersion: '2025-03-26',
        serverInfo: {
          name: 'il-mio-libro-mcp',
          version: '1.0.0',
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
        query?: string;
        projectState?: ProjectState;
      };
      const state = args.projectState;

      if (toolName === 'get_book_overview') {
        if (!state) {
          return jsonRpcSuccess(id, {
            content: [
              {
                type: 'text',
                text: 'Server MCP Il Mio Libro pronto. Passa projectState negli argomenti per leggere i capitoli.',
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

      if (toolName === 'search_memories') {
        const q = (args.query || '').trim().toLowerCase();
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
    return jsonRpcError(
      null,
      -32700,
      error instanceof Error ? error.message : 'Richiesta JSON-RPC non valida.'
    );
  }
}
