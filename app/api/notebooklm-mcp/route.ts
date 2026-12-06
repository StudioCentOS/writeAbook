import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { getDisplayBookTitle } from '@/lib/editorial';
import {
  FirebaseIdentityError,
  readFirebaseIdToken,
  verifyFirebaseIdToken,
  type FirebaseIdentity,
} from '@/lib/server/firebaseIdentity';
import {
  BookAccessError,
  loadBookProjectState,
} from '@/lib/server/firestoreBookReader';
import {
  NOTEBOOKLM_MCP_PROTOCOL_VERSION,
  NOTEBOOKLM_MCP_URL,
  buildNotebookLmWebUrl,
  buildNotebookSourcePayloads,
  extractMcpToolPayload,
  formatNotebookLmItalianError,
  parseMcpStreamableResponse,
  type NotebookLmNotebookSummary,
  type NotebookLmSourceSummary,
} from '@/lib/notebooklmMcp';

export const runtime = 'nodejs';

export const maxDuration = 60;

interface NotebookMcpRequestBody {
  action?: 'list_notebooks' | 'list_sources' | 'sync_book';
  notebookName?: string;
  bookId?: string;
}

class NotebookMcpHttpError extends Error {
  status: number;
  rawMessage: string;

  constructor(status: number, rawMessage: string) {
    super(rawMessage);
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

async function callMcpJsonRpc<T = Record<string, unknown>>(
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
  if (sessionId) {
    headers['Mcp-Session-Id'] = sessionId;
  }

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

  const nextSessionId = res.headers.get('Mcp-Session-Id') || sessionId || null;
  const rawText = await res.text();

  if (!res.ok) {
    let extractedMsg = rawText;
    try {
      const jsonErr = JSON.parse(rawText) as {
        error?: { message?: string; status?: string };
      };
      if (jsonErr?.error?.message) {
        extractedMsg = jsonErr.error.message;
      }
    } catch {
      // Mantiene testo grezzo
    }
    throw new NotebookMcpHttpError(res.status, extractedMsg || res.statusText);
  }

  const envelope = parseMcpStreamableResponse(rawText);
  if (envelope.error) {
    const code = typeof envelope.error.code === 'number' ? envelope.error.code : 400;
    throw new NotebookMcpHttpError(
      code >= 400 && code < 600 ? code : 400,
      envelope.error.message || 'Errore dal server NotebookLM MCP.'
    );
  }

  if (method === 'initialize') {
    return {
      payload: (envelope.result ?? {}) as T,
      sessionId: nextSessionId,
    };
  }

  return {
    payload: extractMcpToolPayload<T>(envelope),
    sessionId: nextSessionId,
  };
}

async function callMcpTool<T = Record<string, unknown>>(
  accessToken: string,
  toolName: string,
  toolArguments: Record<string, unknown>,
  sessionRef: { id: string | null; counter: number }
): Promise<T> {
  if (!sessionRef.id) {
    try {
      sessionRef.counter += 1;
      const initRes = await callMcpJsonRpc(
        accessToken,
        'initialize',
        {
          protocolVersion: NOTEBOOKLM_MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: {
            name: 'laboratorio-editoriale',
            version: '2.0.0',
          },
        },
        sessionRef.counter,
        null
      );
      sessionRef.id = initRes.sessionId;
    } catch (initErr) {
      if (
        initErr instanceof NotebookMcpHttpError &&
        (initErr.status === 401 || initErr.status === 403 || initErr.status === 404)
      ) {
        throw initErr;
      }
    }
  }

  sessionRef.counter += 1;
  const res = await callMcpJsonRpc<T>(
    accessToken,
    'tools/call',
    {
      name: toolName,
      arguments: toolArguments,
    },
    sessionRef.counter,
    sessionRef.id
  );
  sessionRef.id = res.sessionId;
  return res.payload;
}

export async function POST(req: NextRequest) {
  const firebaseIdToken = readFirebaseIdToken(req.headers);
  if (!firebaseIdToken) {
    return NextResponse.json(
      { error: 'Sessione dell’app non disponibile. Accedi di nuovo per continuare.' },
      { status: 401 }
    );
  }

  let identity: FirebaseIdentity;
  try {
    identity = await verifyFirebaseIdToken(firebaseIdToken);
  } catch (error) {
    if (error instanceof FirebaseIdentityError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: 'Verifica della sessione Firebase non disponibile.' },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = match?.[1]?.trim();

  if (!accessToken) {
    return NextResponse.json(
      {
        error:
          'Serve il permesso Google per NotebookLM: tocca «Collega Google NotebookLM» per accedere.',
        needsAuth: true,
      },
      { status: 401 }
    );
  }

  try {
    const rawBody = (await req.json()) as unknown;
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Corpo della richiesta non valido.' }, { status: 400 });
    }
    const body = rawBody as NotebookMcpRequestBody;
    const action = typeof body.action === 'string' ? body.action : 'list_notebooks';
    const sessionRef = { id: null as string | null, counter: 0 };

    if (action === 'list_notebooks') {
      const data = await callMcpTool<{ notebooks?: NotebookLmNotebookSummary[] }>(
        accessToken,
        'list_notebooks',
        {},
        sessionRef
      );
      const notebooks = Array.isArray(data.notebooks) ? data.notebooks : [];
      return NextResponse.json({ notebooks });
    }

    if (action === 'list_sources') {
      const notebookName = typeof body.notebookName === 'string' ? body.notebookName.trim() : '';
      if (!notebookName) {
        return NextResponse.json(
          { error: 'Specifica il taccuino NotebookLM da consultare.' },
          { status: 400 }
        );
      }
      const data = await callMcpTool<{ sources?: NotebookLmSourceSummary[] }>(
        accessToken,
        'list_sources',
        { parent: notebookName },
        sessionRef
      );
      return NextResponse.json({
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
    }

    if (action === 'sync_book') {
      const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';
      if (!bookId) {
        return NextResponse.json(
          { error: 'Seleziona il libro da sincronizzare con NotebookLM.' },
          { status: 400 }
        );
      }

      const state = await loadBookProjectState(bookId, firebaseIdToken, identity);
      const desiredTitle = getDisplayBookTitle(state.registry.bookWorkingTitle);

      let targetNotebook: NotebookLmNotebookSummary | null = null;
      const requestedNotebookName =
        typeof body.notebookName === 'string' ? body.notebookName.trim() : '';

      if (requestedNotebookName) {
        try {
          const existing = await callMcpTool<NotebookLmNotebookSummary>(
            accessToken,
            'get_notebook',
            { name: requestedNotebookName },
            sessionRef
          );
          if (existing?.name) {
            targetNotebook = existing;
          }
        } catch (err) {
          if (
            err instanceof NotebookMcpHttpError &&
            (err.status === 401 || err.status === 403)
          ) {
            throw err;
          }
        }
      }

      if (!targetNotebook) {
        const listed = await callMcpTool<{ notebooks?: NotebookLmNotebookSummary[] }>(
          accessToken,
          'list_notebooks',
          {},
          sessionRef
        );
        const notebooks = Array.isArray(listed.notebooks) ? listed.notebooks : [];
        targetNotebook =
          notebooks.find(
            (n) => n.displayName?.trim().toLowerCase() === desiredTitle.toLowerCase()
          ) ?? null;
      }

      if (!targetNotebook) {
        const created = await callMcpTool<NotebookLmNotebookSummary>(
          accessToken,
          'create_notebook',
          {
            notebook: {
              displayName: desiredTitle,
            },
          },
          sessionRef
        );
        targetNotebook = {
          name: created.name,
          displayName: created.displayName || desiredTitle,
          createTime: created.createTime,
        };
      }

      const currentSourcesRes = await callMcpTool<{
        sources?: NotebookLmSourceSummary[];
      }>(
        accessToken,
        'list_sources',
        { parent: targetNotebook.name },
        sessionRef
      );
      const currentSources = Array.isArray(currentSourcesRes.sources)
        ? currentSourcesRes.sources
        : [];
      const existingNames = currentSources.map((s) => s.displayName || '');

      const toCreate = buildNotebookSourcePayloads(state, existingNames).slice(0, 20);
      let createdCount = 0;

      for (const item of toCreate) {
        await callMcpTool(
          accessToken,
          'create_source',
          {
            parent: targetNotebook.name,
            source: {
              displayName: item.displayName,
              mimeType: 'text/markdown',
              textContent: {
                content: item.markdownContent,
              },
            },
          },
          sessionRef
        );
        createdCount += 1;
      }

      const updatedSourcesRes =
        createdCount > 0
          ? await callMcpTool<{ sources?: NotebookLmSourceSummary[] }>(
              accessToken,
              'list_sources',
              { parent: targetNotebook.name },
              sessionRef
            )
          : currentSourcesRes;

      const finalSources = Array.isArray(updatedSourcesRes.sources)
        ? updatedSourcesRes.sources
        : currentSources;

      return NextResponse.json({
        notebookName: targetNotebook.name,
        displayName: targetNotebook.displayName || desiredTitle,
        notebookUrl: buildNotebookLmWebUrl(targetNotebook.name),
        createdCount,
        totalSourcesCount: finalSources.length,
        sources: finalSources,
      });
    }

    return NextResponse.json({ error: 'Azione non supportata.' }, { status: 400 });
  } catch (error) {
    if (error instanceof FirebaseIdentityError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof BookAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof NotebookMcpHttpError) {
      return NextResponse.json(
        {
          error: formatNotebookLmItalianError(error.status, error.rawMessage),
          needsAuth: error.status === 401,
        },
        { status: error.status >= 400 && error.status < 600 ? error.status : 502 }
      );
    }
    const rawMsg = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: formatNotebookLmItalianError(500, rawMsg) },
      { status: 500 }
    );
  }
}
