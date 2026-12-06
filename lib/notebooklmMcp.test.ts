import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState } from './editorial';
import {
  attachNotebookLmMcpProtocolMetadata,
  buildWriteAbookNotebookTitle,
  buildNotebookLmMcpRequestHeaders,
  buildNotebookLmWebUrl,
  buildNotebookSourcePayloads,
  extractMcpToolPayload,
  formatNotebookLmItalianError,
  parseMcpStreamableResponse,
} from './notebooklmMcp';

test('NotebookLM titles include a stable per-book identity marker', () => {
  const first = buildWriteAbookNotebookTitle('Storie di famiglia', 'a1b2c3d4e5f60718');
  const second = buildWriteAbookNotebookTitle('Storie di famiglia', '1122334455667788');

  assert.notEqual(first, second);
  assert.match(first, /WBK-a1b2c3d4e5f60718$/);
  assert.match(second, /WBK-1122334455667788$/);
  assert.equal(
    buildWriteAbookNotebookTitle('Storie di famiglia', 'a1b2c3d4e5f60718'),
    first
  );
});

test('parseMcpStreamableResponse parses plain JSON and SSE stream payloads cleanly', () => {
  const jsonEnv = parseMcpStreamableResponse(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      result: { content: [{ type: 'text', text: '{"notebooks":[{"name":"notebooks/nb-1","displayName":"Libro"}]}' }] },
    })
  );
  const extracted = extractMcpToolPayload<{ notebooks: { name: string }[] }>(jsonEnv);
  assert.equal(extracted.notebooks[0].name, 'notebooks/nb-1');

  const sseBody = [
    'event: message',
    'data: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"{\\"name\\":\\"notebooks/nb-sse\\"}"}]}}',
    '',
  ].join('\n');
  const sseEnv = parseMcpStreamableResponse(sseBody);
  const sseExtracted = extractMcpToolPayload<{ name: string }>(sseEnv);
  assert.equal(sseExtracted.name, 'notebooks/nb-sse');
});

test('extractMcpToolPayload throws meaningful error on isError or JSON-RPC error', () => {
  assert.throws(
    () =>
      extractMcpToolPayload({
        jsonrpc: '2.0',
        id: 1,
        error: { code: 403, message: 'WORKSPACE_ACCOUNT_NOT_SUPPORTED' },
      }),
    /WORKSPACE_ACCOUNT_NOT_SUPPORTED/
  );

  assert.throws(
    () =>
      extractMcpToolPayload({
        jsonrpc: '2.0',
        id: 1,
        result: { isError: true, content: [{ type: 'text', text: 'Permission denied' }] },
      }),
    /Permission denied/
  );
});

test('buildNotebookSourcePayloads formats overview, memories, and chapters and skips existing titles', () => {
  const state = createInitialProjectState();
  state.registry.bookWorkingTitle = 'Vento sul Molo';
  state.registry.bookConcept = 'Una storia di mare e famiglia.';
  state.ideas.push({
    id: 'src_1',
    title: 'Barca azzurra',
    content: 'Mio padre dipinse la barca di azzurro nel 1978.',
    category: 'ricordo',
    factType: 'fatto_reale',
    createdAt: new Date().toISOString(),
  });
  state.chapters.push({
    id: 'cap_1',
    order: 1,
    title: 'Il porto alle cinque',
    summary: 'La partenza mattutina.',
    content: 'Alle cinque del mattino il porto profumava di sale.',
    status: 'approvata',
    missingDetails: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const firstSync = buildNotebookSourcePayloads(state, []);
  assert.equal(firstSync.length, 3);
  assert.equal(firstSync[0].displayName, '00 · Scheda editoriale e stile — Vento sul Molo');
  assert.equal(firstSync[1].displayName, 'Ricordo · Barca azzurra');
  assert.equal(firstSync[2].displayName, 'Cap. 1 · Il porto alle cinque');

  const secondSync = buildNotebookSourcePayloads(
    state,
    firstSync.map((s) => s.displayName)
  );
  assert.equal(secondSync.length, 0);
});

test('buildNotebookLmWebUrl and formatNotebookLmItalianError produce friendly Italian output', () => {
  assert.equal(
    buildNotebookLmWebUrl('notebooks/abc-123'),
    'https://notebooklm.google.com/notebook/abc-123'
  );
  assert.match(
    formatNotebookLmItalianError(403, 'WORKSPACE_ACCOUNT_NOT_SUPPORTED'),
    /account Google personale/i
  );
  assert.match(
    formatNotebookLmItalianError(403, 'API has not been used in project gen-lang'),
    /Google Cloud Console/i
  );
});


test('Gemini Notebook MCP requests use the documented protocol version and method/tool headers', () => {
  const headers = buildNotebookLmMcpRequestHeaders('tools/call', 'create_source');
  assert.equal(headers['MCP-Protocol-Version'], '2026-07-28');
  assert.equal(headers['Mcp-Method'], 'tools/call');
  assert.equal(headers['Mcp-Name'], 'create_source');

  const params = attachNotebookLmMcpProtocolMetadata({
    name: 'create_source',
    arguments: { parent: 'notebooks/abc' },
  });
  assert.equal(
    (params._meta as Record<string, unknown>)['io.modelcontextprotocol/protocolVersion'],
    '2026-07-28'
  );
  assert.equal(params.name, 'create_source');
});


test('app-managed NotebookLM names are distinct from a user notebook with the same book title', () => {
  assert.equal(
    buildWriteAbookNotebookTitle('La mia storia'),
    'Il Mio Libro · La mia storia'
  );
  assert.equal(
    buildWriteAbookNotebookTitle('   '),
    'Il Mio Libro · Nuovo Libro'
  );
});
