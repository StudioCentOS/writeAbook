import {
  BOOK_CHAPTER_STATUS_LABELS,
  FACT_TYPE_LABELS,
  IDEA_CATEGORY_LABELS,
  PROJECT_FORMAT_LABELS,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ProjectState,
} from './editorial';

export const NOTEBOOKLM_MCP_URL = 'https://notebook.googleapis.com/mcp';
export const NOTEBOOKLM_MCP_PROTOCOL_VERSION = '2026-07-28';

export function buildWriteAbookNotebookTitle(
  bookTitle: string,
  identityMarker?: string
): string {
  const marker = identityMarker?.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const cleanTitle = bookTitle.trim().slice(0, marker ? 96 : 120) || 'Nuovo Libro';
  return marker
    ? `Il Mio Libro · ${cleanTitle} · WBK-${marker}`
    : `Il Mio Libro · ${cleanTitle}`;
}

export function buildNotebookLmMcpRequestHeaders(
  method: string,
  toolName?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'MCP-Protocol-Version': NOTEBOOKLM_MCP_PROTOCOL_VERSION,
    'Mcp-Method': method,
  };
  if (toolName) headers['Mcp-Name'] = toolName;
  return headers;
}

export function attachNotebookLmMcpProtocolMetadata(
  params: Record<string, unknown>
): Record<string, unknown> {
  const currentMeta =
    params._meta && typeof params._meta === 'object' && !Array.isArray(params._meta)
      ? (params._meta as Record<string, unknown>)
      : {};

  return {
    ...params,
    _meta: {
      ...currentMeta,
      'io.modelcontextprotocol/protocolVersion': NOTEBOOKLM_MCP_PROTOCOL_VERSION,
    },
  };
}

export interface NotebookLmNotebookSummary {
  name: string;
  displayName: string;
  createTime?: string;
}

export interface NotebookLmSourceSummary {
  name: string;
  displayName: string;
  state?: string;
  mimeType?: string;
  createTime?: string;
}

export interface NotebookLmSourcePayload {
  displayName: string;
  markdownContent: string;
}

export interface JsonRpcResponseEnvelope {
  jsonrpc?: string;
  id?: number | string | null;
  result?: {
    content?: Array<{ type?: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
    [key: string]: unknown;
  };
  error?: {
    code?: number;
    message?: string;
    data?: unknown;
  };
}

/**
 * Estrae il payload JSON-RPC 2.0 da una risposta MCP Streamable HTTP
 * che può arrivare sia come JSON puro (`application/json`) sia come SSE (`text/event-stream`).
 */
export function parseMcpStreamableResponse(rawBody: string): JsonRpcResponseEnvelope {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    throw new Error('Risposta vuota dal server NotebookLM MCP.');
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as JsonRpcResponseEnvelope | JsonRpcResponseEnvelope[];
    if (Array.isArray(parsed)) {
      const first = parsed[parsed.length - 1];
      if (!first) throw new Error('Array JSON-RPC vuoto da NotebookLM MCP.');
      return first;
    }
    return parsed;
  }

  // Formato text/event-stream: righe "data: {...}"
  const dataLines: string[] = [];
  const candidates: JsonRpcResponseEnvelope[] = [];
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      dataLines.push(payload);
      try {
        candidates.push(JSON.parse(payload) as JsonRpcResponseEnvelope);
      } catch {
        // Potrebbe essere un evento multi-riga: gestito sotto
      }
    } else if (line.trim() === '' && dataLines.length > 0 && candidates.length === 0) {
      try {
        candidates.push(JSON.parse(dataLines.join('\n')) as JsonRpcResponseEnvelope);
      } catch {
        // Continua
      }
      dataLines.length = 0;
    }
  }

  if (candidates.length > 0) {
    const withResultOrError = candidates.find((c) => c.result !== undefined || c.error !== undefined);
    return withResultOrError ?? candidates[candidates.length - 1];
  }

  throw new Error('Formato risposta non riconosciuto da NotebookLM MCP.');
}

/**
 * Estrae il contenuto JSON restituito da una chiamata `tools/call` MCP.
 */
export function extractMcpToolPayload<T = Record<string, unknown>>(
  envelope: JsonRpcResponseEnvelope
): T {
  if (envelope.error) {
    throw new Error(envelope.error.message || 'Errore dal server Google NotebookLM MCP.');
  }
  const result = envelope.result;
  if (!result) {
    throw new Error('Risposta MCP priva di risultato.');
  }
  if (result.structuredContent && typeof result.structuredContent === 'object') {
    if (result.isError) {
      const msg = JSON.stringify(result.structuredContent);
      throw new Error(msg);
    }
    return result.structuredContent as T;
  }

  const textPart = result.content?.find(
    (c) => typeof c.text === 'string' && c.text.trim().length > 0
  )?.text;

  if (result.isError) {
    throw new Error(textPart || 'Google NotebookLM MCP ha rifiutato l’operazione.');
  }

  if (!textPart) {
    return result as unknown as T;
  }

  try {
    return JSON.parse(textPart) as T;
  } catch {
    return { rawText: textPart } as unknown as T;
  }
}

export function extractNotebookIdFromName(name: string): string {
  const cleaned = name.trim().replace(/^\/+/, '');
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || cleaned;
}

export function buildNotebookLmWebUrl(notebookName: string): string {
  const id = extractNotebookIdFromName(notebookName);
  return `https://notebooklm.google.com/notebook/${encodeURIComponent(id)}`;
}

/**
 * Converte lo stato del libro corrente in fonti Markdown ordinate per NotebookLM,
 * evitando di ricreare fonti già presenti nello stesso taccuino.
 */
export function buildNotebookSourcePayloads(
  state: ProjectState,
  existingDisplayNames: string[] = []
): NotebookLmSourcePayload[] {
  const existingSet = new Set(existingDisplayNames.map((n) => n.trim().toLowerCase()));
  const payloads: NotebookLmSourcePayload[] = [];
  const reg = state.registry;
  const displayTitle = getDisplayBookTitle(reg.bookWorkingTitle);
  const displayAuthor = getDisplayAuthorName(reg.authorName);

  const overviewTitle = `00 · Scheda editoriale e stile — ${displayTitle.slice(0, 55)}`;
  const overviewLines = [
    `# ${displayTitle}`,
    reg.bookSubtitle ? `**Sottotitolo:** ${reg.bookSubtitle}` : '',
    `**Autore:** ${displayAuthor}`,
    `**Formato dell'opera:** ${PROJECT_FORMAT_LABELS[reg.projectFormat]}`,
    `**Passo dell'intervista:** ${state.currentPhase} di 7`,
    '',
    '## Idea e significato del libro',
    reg.bookConcept || 'Da completare insieme all’autore.',
    reg.bookMeaning ? `**Significato profondo:** ${reg.bookMeaning}` : '',
    reg.writingGoals ? `**Obiettivi:** ${reg.writingGoals}` : '',
    reg.dailyWritingFrequency ? `**Ritmo di scrittura:** ${reg.dailyWritingFrequency}` : '',
    reg.informationTypes ? `**Tipologia di informazioni:** ${reg.informationTypes}` : '',
    reg.bookPromise ? `\n**Promessa ai lettori:** ${reg.bookPromise}` : '',
    reg.targetReaders ? `**Lettori:** ${reg.targetReaders}` : '',
    reg.genreAndTone ? `**Genere e tono:** ${reg.genreAndTone}` : '',
    reg.styleGuidelines ? `**Linee guida di stile:** ${reg.styleGuidelines}` : '',
    reg.plannedStructure ? `**Struttura prevista:** ${reg.plannedStructure}` : '',
    reg.boundariesAndExclusions ? `**Confini e cose da evitare:** ${reg.boundariesAndExclusions}` : '',
    '',
    '## Fatti confermati',
    ...(reg.confirmedFacts.length > 0
      ? reg.confirmedFacts.map((f) => `- ${f}`)
      : ['- Nessun fatto registrato ancora.']),
    '',
    '## Punti da verificare',
    ...(reg.itemsToVerify.length > 0
      ? reg.itemsToVerify.map((v) => `- ${v}`)
      : ['- Nessun punto aperto.']),
  ]
    .filter((line) => line !== '')
    .join('\n');

  if (!existingSet.has(overviewTitle.toLowerCase())) {
    payloads.push({
      displayName: overviewTitle,
      markdownContent: overviewLines,
    });
  }

  for (const idea of state.ideas) {
    const cleanTitle = idea.title.trim().slice(0, 70) || 'Appunto senza titolo';
    const displayName = `Ricordo · ${cleanTitle}`;
    if (existingSet.has(displayName.toLowerCase())) continue;

    const md = [
      `# ${idea.title}`,
      `- **Categoria:** ${IDEA_CATEGORY_LABELS[idea.category]}`,
      `- **Natura:** ${FACT_TYPE_LABELS[idea.factType]}`,
      `- **Autore:** ${displayAuthor}`,
      '',
      idea.content,
    ].join('\n');

    payloads.push({
      displayName,
      markdownContent: md,
    });
  }

  const orderedChapters = [...state.chapters].sort((a, b) => a.order - b.order);
  for (const ch of orderedChapters) {
    const cleanTitle = ch.title.trim().slice(0, 70) || `Capitolo ${ch.order}`;
    const displayName = `Cap. ${ch.order} · ${cleanTitle}`;
    if (existingSet.has(displayName.toLowerCase())) continue;

    const md = [
      `# Capitolo ${ch.order}: ${ch.title}`,
      `- **Stato:** ${BOOK_CHAPTER_STATUS_LABELS[ch.status]}`,
      ch.summary ? `- **Sintesi:** ${ch.summary}` : '',
      '',
      ch.content,
      ch.missingDetails.length > 0
        ? `\n## Dettagli da chiarire con l’autore\n${ch.missingDetails.map((d) => `- ${d}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    payloads.push({
      displayName,
      markdownContent: md,
    });
  }

  return payloads;
}

export function formatNotebookLmItalianError(status: number, rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('workspace_account_not_supported')) {
    return 'Google NotebookLM API in questa anteprima accetta solo un account Google personale (@gmail.com), non un account Google Workspace aziendale.';
  }
  if (
    status === 404 ||
    lower.includes('not_found') ||
    lower.includes('signed in') ||
    lower.includes('has not used')
  ) {
    return 'Per attivare il collegamento, apri prima una volta notebooklm.google.com con questo account Google, poi riprova qui.';
  }
  if (
    status === 403 &&
    (lower.includes('has not been used in project') ||
      lower.includes('is disabled') ||
      lower.includes('accessnotconfigured') ||
      lower.includes('notebook.googleapis.com'))
  ) {
    return 'L’API Google NotebookLM (notebook.googleapis.com) non è attiva su questo progetto Google Cloud: attivala in Google Cloud Console oppure usa subito «Scarica fonti ordinate (.md)» qui sotto per caricare il libro su notebooklm.google.com.';
  }
  if (status === 401 || lower.includes('unauthenticated') || lower.includes('invalid authentication')) {
    return 'Il permesso Google per NotebookLM è scaduto: tocca «Collega Google NotebookLM» per rinnovarlo.';
  }
  if (status === 403) {
    return 'Permesso negato da Google NotebookLM: verifica di aver spuntato la casella di accesso ai taccuini quando hai effettuato il login con Google.';
  }
  return `Google NotebookLM ha risposto con un avviso (${status || 'errore'}): ${rawMessage.slice(0, 180)}`;
}
