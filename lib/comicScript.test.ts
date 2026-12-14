import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState } from './editorial';
import { createEmptyComicPage, type ComicPage } from './comicModel';
import {
  buildComicScriptHtml,
  buildComicScriptSections,
  buildComicScriptText,
} from './comicScript';

function makePage(id: string, chapterId: string, order: number): ComicPage {
  const page = createEmptyComicPage({
    bookId: 'book-1',
    ownerId: 'owner-1',
    chapterId,
    order,
    title: 'Tavola ' + order,
    nowIso: '2026-01-01T00:00:00.000Z',
  });
  return {
    ...page,
    id,
    imageAssetId: 'asset-' + id,
    imageWidthPx: 1838,
    imageHeightPx: 2775,
    balloons: [
      {
        id: 'b1',
        speaker: 'Ana',
        text: 'Salpiamo <adesso>',
        x: 0.5,
        y: 0.2,
        width: 0.3,
        height: 0.1,
        style: 'parlato',
        tail: 'basso',
      },
    ],
    captions: [{ id: 'c1', text: 'Il porto all’alba', position: 'alto' }],
    sfx: [{ id: 's1', text: 'SBAM', x: 0.7, y: 0.4, rotation: -8 }],
  };
}

function makeState() {
  const state = createInitialProjectState({ id: 'book-1', authorName: 'Ada Rossi' });
  state.registry.workType = 'fumetto';
  state.registry.bookWorkingTitle = 'Onde Granata';
  state.chapters.push(
    {
      id: 'cap-2',
      order: 2,
      title: 'La tempesta',
      summary: 'Secondo episodio.',
      content: '',
      status: 'proposta',
      missingDetails: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'cap-1',
      order: 1,
      title: 'Il porto',
      summary: 'Primo episodio.',
      content: '',
      status: 'proposta',
      missingDetails: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }
  );
  state.pages.push(makePage('p2', 'cap-2', 1), makePage('p1', 'cap-1', 1));
  return state;
}

test('buildComicScriptSections orders episodes and collects the page text', () => {
  const script = buildComicScriptSections(makeState());
  assert.equal(script.title, 'Onde Granata');
  assert.equal(script.author, 'Ada Rossi');
  assert.deepEqual(script.episodes.map((episode) => episode.id), ['cap-1', 'cap-2']);
  assert.deepEqual(script.episodes[0].pages.map((page) => page.id), ['p1']);
  assert.deepEqual(script.episodes[0].pages[0].dialogue, ['Ana: Salpiamo <adesso>']);
  assert.deepEqual(script.episodes[0].pages[0].captions, ['In alto: Il porto all’alba']);
  assert.deepEqual(script.episodes[0].pages[0].effects, ['SBAM']);
  assert.equal(script.pageCount, 2);
  assert.equal(script.printPageCount, 24);
});

test('buildComicScriptText writes a readable script', () => {
  const text = buildComicScriptText(makeState());
  assert.match(text, /Onde Granata/);
  assert.match(text, /Episodio 1: Il porto/);
  assert.match(text, /--- Tavola 1: Tavola 1 ---/);
  assert.match(text, /Ana: Salpiamo <adesso>/);
  assert.match(text, /Pagine di stampa: 24/);
});

test('buildComicScriptHtml escapes the user text', () => {
  const html = buildComicScriptHtml(makeState());
  assert.match(html, /<h1>Onde Granata<\/h1>/);
  assert.match(html, /Ana: Salpiamo &lt;adesso&gt;/);
  assert.ok(html.includes('all’alba'));
  assert.ok(!html.includes('<adesso>'));
});

test('buildComicScriptText handles an empty comic', () => {
  const state = createInitialProjectState({ id: 'book-1' });
  state.registry.workType = 'fumetto';
  const text = buildComicScriptText(state);
  assert.match(text, /Nuovo Fumetto/);
  assert.match(text, /Tavole: 0/);
});
