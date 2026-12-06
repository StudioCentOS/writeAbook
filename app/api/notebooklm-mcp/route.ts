import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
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
  NOTEBOOKLM_MCP_URL,
  attachNotebookLmMcpProtocolMetadata,
  buildWriteAbookNotebookTitle,
  buildNotebookLmMcpRequestHeaders,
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
  action?: 'list_notebooks' | 'list_sources' | 'ensure_notebook' | 'sync_book';
  notebookName?: string;
  bookId?: string;
}

function getNotebookIdentityMarker(uid: string, bookId: string): string {
  return createHash('sha256')
    .update(uid + ':' + bookId, 'utf8')
    .digest('hex')
    .slice(0, 16);
}

function notebookMatchesBook(
  notebook: NotebookLmNotebookSummary,
  identityMarker: string
): boolean {
  return notebook.displayName?.trim().endsWith('WBK-' + identityMarker) === true;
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

async function callMcpTool<T = Record<string, unknown>>(
  accessToken: string,
  toolName: string,
  toolArguments: Record<string, unknown>,
  requestRef: { counter: number }
): Promise<T> {
  requestRef.counter += 1;
  const requestId = requestRef.counter;
  const params = attachNotebookLmMcpProtocolMetadata({
    name: toolName,
    arguments: toolArguments,
  });
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    ...buildNotebookLmMcpRequestHeaders('tools/call', toolName),
  };

  let response: Response;
  try {
    response = await fetch(NOTEBOOKLM_MCP_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: requestId,
        method: 'tools/call',
        params,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new NotebookMcpHttpError(
      503,
      'Il servizio Gemini Notebook non è raggiungibile in questo momento.'
    );
  }

  const rawText = await response.text();
  if (!response.ok) {
    let extractedMsg = rawText;
    try {
      const jsonErr = JSON.parse(rawText) as {
        error?: { message?: string; status?: string };
      };
      if (jsonErr?.error?.message) extractedMsg = jsonErr.error.message;
    } catch {
      // Mantiene il testo originale della risposta.
    }
    throw new NotebookMcpHttpError(
      response.status,
      extractedMsg || response.statusText
    );
  }

  const envelope = parseMcpStreamableResponse(rawText);
  if (envelope.error) {
    const code = typeof envelope.error.code === 'number' ? envelope.error.code : 400;
    throw new NotebookMcpHttpError(
      code >= 400 && code < 600 ? code : 400,
      envelope.error.message || 'Errore dal server Gemini Notebook MCP.'
    );
  }

  return extractMcpToolPayload<T>(envelope);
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
    const requestRef = { counter: 0 };

    if (action === 'list_notebooks') {
      const data = await callMcpTool<{ notebooks?: NotebookLmNotebookSummary[] }>(
        accessToken,
        'list_notebooks',
        {},
        requestRef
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
        requestRef
      );
      return NextResponse.json({
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
    }

    if (action === 'ensure_notebook') {
      const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';
      if (!bookId) {
        return NextResponse.json(
          { error: 'Seleziona il libro per preparare il suo taccuino.' },
          { status: 400 }
        );
      }

      const state = await loadBookProjectState(bookId, firebaseIdToken, identity);
      const identityMarker = getNotebookIdentityMarker(identity.uid, bookId);
      const desiredTitle = buildWriteAbookNotebookTitle(
        getDisplayBookTitle(state.registry.bookWorkingTitle),
        identityMarker
      );
      const listed = await callMcpTool<{ notebooks?: NotebookLmNotebookSummary[] }>(
        accessToken,
        'list_notebooks',
        {},
        requestRef
      );
      const notebooks = Array.isArray(listed.notebooks) ? listed.notebooks : [];
      let targetNotebook =
        notebooks.find(
          (notebook) => notebookMatchesBook(notebook, identityMarker)
        ) ?? null;

      if (!targetNotebook) {
        const created = await callMcpTool<NotebookLmNotebookSummary>(
          accessToken,
          'create_notebook',
          { notebook: { displayName: desiredTitle } },
          requestRef
        );
        if (!created?.name) {
          throw new NotebookMcpHttpError(
            502,
            'Gemini Notebook non ha restituito il riferimento del nuovo taccuino.'
          );
        }
        targetNotebook = {
          name: created.name,
          displayName: created.displayName || desiredTitle,
          createTime: created.createTime,
        };
      }

      const sourcesResult = await callMcpTool<{ sources?: NotebookLmSourceSummary[] }>(
        accessToken,
        'list_sources',
        { parent: targetNotebook.name },
        requestRef
      );
      const sources = Array.isArray(sourcesResult.sources) ? sourcesResult.sources : [];

      return NextResponse.json({
        notebookName: targetNotebook.name,
        displayName: targetNotebook.displayName || desiredTitle,
        notebookUrl: buildNotebookLmWebUrl(targetNotebook.name),
        totalSourcesCount: sources.length,
        createdEmpty: sources.length === 0,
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
      const identityMarker = getNotebookIdentityMarker(identity.uid, bookId);
      const desiredTitle = buildWriteAbookNotebookTitle(
        getDisplayBookTitle(state.registry.bookWorkingTitle),
        identityMarker
      );

      let targetNotebook: NotebookLmNotebookSummary | null = null;
      const requestedNotebookName =
        typeof body.notebookName === 'string' ? body.notebookName.trim() : '';

      if (requestedNotebookName) {
        try {
          const existing = await callMcpTool<NotebookLmNotebookSummary>(
            accessToken,
            'get_notebook',
            { name: requestedNotebookName },
            requestRef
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
          requestRef
        );
        const notebooks = Array.isArray(listed.notebooks) ? listed.notebooks : [];
        targetNotebook =
          notebooks.find(
            (n) => notebookMatchesBook(n, identityMarker)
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
          requestRef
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
        requestRef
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
          requestRef
        );
        createdCount += 1;
      }

      const updatedSourcesRes =
        createdCount > 0
          ? await callMcpTool<{ sources?: NotebookLmSourceSummary[] }>(
              accessToken,
              'list_sources',
              { parent: targetNotebook.name },
              requestRef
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
