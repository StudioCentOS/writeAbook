import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMIC_MIN_PRINT_PAGES,
  clampNumber,
  clampText,
  clampUnit,
  createComicId,
  createEmptyComicPage,
  estimateComicPrintPages,
  getComicEpisodeLabel,
  getComicPagePixelDpi,
  getComicPagePrintFileName,
  getComicPageReadiness,
  getWorkType,
  normalizeComicPage,
  normalizeComicPages,
  normalizeComicSpec,
  resequenceComicPages,
  sortComicPages,
  type ComicPage,
} from './comicModel';
import { DEFAULT_COMIC_SPEC } from './comicModel';

function makePage(overrides: Partial<ComicPage> = {}): ComicPage {
  return {
    ...createEmptyComicPage({
      bookId: 'book-1',
      ownerId: 'owner-1',
      chapterId: 'cap-1',
      order: 1,
      title: 'Tavola',
      nowIso: '2026-01-01T00:00:00.000Z',
    }),
    ...overrides,
  };
}

test('getWorkType maps only fumetto to fumetto', () => {
  assert.equal(getWorkType('fumetto'), 'fumetto');
  assert.equal(getWorkType('libro'), 'libro');
  assert.equal(getWorkType(undefined), 'libro');
  assert.equal(getWorkType('romanzo'), 'libro');
});

test('normalizeComicSpec fills defaults and clamps values', () => {
  assert.deepEqual(normalizeComicSpec(undefined), DEFAULT_COMIC_SPEC);
  assert.equal(normalizeComicSpec({ dpi: 999 }).dpi, 600);
  assert.equal(normalizeComicSpec({ dpi: 10 }).dpi, 72);
  assert.equal(normalizeComicSpec({ bleedMm: 20 }).bleedMm, 10);
  assert.equal(normalizeComicSpec({ pagesPerEpisode: 0 }).pagesPerEpisode, 1);
  assert.equal(normalizeComicSpec({ readingDirection: 'rtl' }).readingDirection, 'rtl');
  assert.equal(normalizeComicSpec({ colorMode: 'x' }).colorMode, 'colore');
  assert.equal(normalizeComicSpec({ volumeNumber: 200 }).volumeNumber, 99);
});

test('clampNumber rejects non-finite values and clamps', () => {
  assert.equal(clampNumber('12', 0, 10, 5), 10);
  assert.equal(clampNumber(Number.NaN, 0, 10, 5), 5);
  assert.equal(clampNumber(undefined, 0, 10, 5), 5);
  assert.equal(clampNumber(3, 0, 10, 5), 3);
});

test('clampUnit clamps to the page', () => {
  assert.equal(clampUnit(-1), 0);
  assert.equal(clampUnit(2), 1);
  assert.equal(clampUnit('x'), 0.5);
  assert.equal(clampUnit('0.25'), 0.25);
});

test('clampText trims, slices and rejects non-strings', () => {
  assert.equal(clampText('  ciao  '), 'ciao');
  assert.equal(clampText('abcdef', 3), 'abc');
  assert.equal(clampText(null), '');
  assert.equal(clampText(42), '');
  assert.equal(clampText('x'.repeat(700)).length, 600);
});

test('createComicId prefixes and caps the id', () => {
  assert.ok(createComicId('page').startsWith('page-'));
  assert.ok(createComicId('page').length <= 128);
  assert.notEqual(createComicId('page'), createComicId('page'));
});

test('createEmptyComicPage builds a draft page', () => {
  const page = createEmptyComicPage({
    bookId: 'book-1',
    ownerId: 'owner-1',
    chapterId: 'cap-1',
    order: 1,
    title: 'Tavola',
    nowIso: '2026-01-01T00:00:00.000Z',
  });
  assert.ok(page.id.startsWith('page-'));
  assert.equal(page.bookId, 'book-1');
  assert.equal(page.chapterId, 'cap-1');
  assert.equal(page.order, 1);
  assert.equal(page.title, 'Tavola');
  assert.equal(page.status, 'bozza');
  assert.equal(page.imageAssetId, '');
  assert.equal(page.balloons.length, 0);
  assert.equal(page.captions.length, 0);
  assert.equal(page.sfx.length, 0);
  assert.equal(page.createdAt, '2026-01-01T00:00:00.000Z');
});

test('normalizeComicPage rejects pages without identity', () => {
  const values: unknown[] = [{}, { id: 'p' }, { id: 'p', bookId: 'b', ownerId: 'o' }];
  for (const value of values) {
    assert.equal(normalizeComicPage(value), null);
  }
});

test('normalizeComicPage clamps a full page', () => {
  const page = normalizeComicPage({
    id: 'p1',
    bookId: 'b1',
    ownerId: 'o1',
    chapterId: 'c1',
    order: 0,
    imageWidthPx: 99999,
    imageHeightPx: -5,
    imageSha256: 'a'.repeat(80),
    status: 'strano',
    balloons: [],
    captions: [],
    sfx: [],
  });
  assert.ok(page);
  assert.equal(page.order, 1);
  assert.equal(page.imageWidthPx, 30000);
  assert.equal(page.imageHeightPx, 0);
  assert.equal(page.imageSha256.length, 64);
  assert.equal(page.status, 'bozza');
});

test('normalizeComicPage drops empty text and caps lists', () => {
  const balloons = Array.from({ length: 50 }, (_, i) => ({ text: i === 0 ? 'Ciao' : '' }));
  const captions = Array.from({ length: 12 }, (_, i) => ({ text: i === 0 ? 'Didascalia' : '' }));
  const sfx = Array.from({ length: 25 }, (_, i) => ({ text: i === 0 ? 'BOOM' : '' }));
  const page = normalizeComicPage({
    id: 'p1',
    bookId: 'b1',
    ownerId: 'o1',
    chapterId: 'c1',
    order: 1,
    balloons,
    captions,
    sfx,
  });
  assert.ok(page);
  assert.equal(page.balloons.length, 1);
  assert.equal(page.captions.length, 1);
  assert.equal(page.sfx.length, 1);
});

test('normalizeComicPage clamps balloon geometry and enums', () => {
  const page = normalizeComicPage({
    id: 'p1',
    bookId: 'b1',
    ownerId: 'o1',
    chapterId: 'c1',
    order: 1,
    balloons: [{ text: 'Ehi', x: 2, y: -1, width: 5, height: 0, style: 'strano', tail: 'strano' }],
  });
  assert.ok(page);
  const balloon = page.balloons[0]!;
  assert.equal(balloon.x, 1);
  assert.equal(balloon.y, 0);
  assert.equal(balloon.width, 0.9);
  assert.equal(balloon.height, 0.03);
  assert.equal(balloon.style, 'parlato');
  assert.equal(balloon.tail, 'nessuna');
});

test('normalizeComicPage keeps valid balloon values', () => {
  const page = normalizeComicPage({
    id: 'p1',
    bookId: 'b1',
    ownerId: 'o1',
    chapterId: 'c1',
    order: 1,
    balloons: [
      { id: 'b1', speaker: 'Ana', text: 'Ehi', x: 0.25, y: 0.75, width: 0.4, height: 0.2, style: 'urlo', tail: 'basso' },
    ],
  });
  assert.ok(page);
  const balloon = page.balloons[0]!;
  assert.equal(balloon.id, 'b1');
  assert.equal(balloon.speaker, 'Ana');
  assert.equal(balloon.text, 'Ehi');
  assert.equal(balloon.x, 0.25);
  assert.equal(balloon.y, 0.75);
  assert.equal(balloon.width, 0.4);
  assert.equal(balloon.height, 0.2);
  assert.equal(balloon.style, 'urlo');
  assert.equal(balloon.tail, 'basso');
});

test('normalizeComicPages sorts by chapter then order', () => {
  const pages = normalizeComicPages([
    { id: 'c2-order-1', bookId: 'b', ownerId: 'o', chapterId: 'c2', order: 1 },
    { id: 'c1-order-2', bookId: 'b', ownerId: 'o', chapterId: 'c1', order: 2 },
    { id: 'c1-order-1', bookId: 'b', ownerId: 'o', chapterId: 'c1', order: 1 },
  ]);
  assert.deepEqual(
    pages.map((page) => page.id),
    ['c1-order-1', 'c1-order-2', 'c2-order-1']
  );
  assert.deepEqual(normalizeComicPages('x'), []);
});

test('sortComicPages does not mutate its input', () => {
  const pageA = makePage({ id: 'a', chapterId: 'c1', order: 2 });
  const pageB = makePage({ id: 'b', chapterId: 'c1', order: 1 });
  const input = [pageA, pageB];
  const original = input.map((page) => page.id);
  const sorted = sortComicPages(input);
  assert.deepEqual(input.map((page) => page.id), original);
  assert.deepEqual(sorted.map((page) => page.id), ['b', 'a']);
});

test('resequenceComicPages renumbers only one chapter', () => {
  const pages = [
    makePage({ id: 'a', chapterId: 'cap-1', order: 4 }),
    makePage({ id: 'b', chapterId: 'cap-1', order: 9 }),
    makePage({ id: 'c', chapterId: 'cap-2', order: 1 }),
  ];
  const result = resequenceComicPages(pages, 'cap-1');
  assert.equal(result.length, 3);
  assert.equal(result.find((page) => page.id === 'a')!.order, 1);
  assert.equal(result.find((page) => page.id === 'b')!.order, 2);
  assert.equal(result.find((page) => page.id === 'c')!.order, 1);
});

test('getComicPagePrintFileName pads episode and page', () => {
  assert.equal(getComicPagePrintFileName(1, 1), 'pages/ep01-p001.png');
  assert.equal(getComicPagePrintFileName(12, 345), 'pages/ep12-p345.png');
});

test('getComicPagePixelDpi reports 300 for the 6x9 bleed canvas', () => {
  assert.equal(Math.round(getComicPagePixelDpi({ imageWidthPx: 1838, imageHeightPx: 2775 })), 300);
  assert.equal(getComicPagePixelDpi({ imageWidthPx: 0, imageHeightPx: 0 }), 0);
});

test('getComicPageReadiness blocks a page without art', () => {
  const readiness = getComicPageReadiness(makePage());
  assert.equal(readiness.ready, false);
  assert.ok(readiness.blocking.includes('Manca la tavola.'));
});

test('getComicPageReadiness warns below 300 DPI and out of bounds', () => {
  const readiness = getComicPageReadiness(
    makePage({
      imageAssetId: 'asset-1',
      imageWidthPx: 900,
      imageHeightPx: 1400,
      balloons: [
        { id: 'b1', speaker: '', text: 'Ehi', x: 0.95, y: 0.5, width: 0.4, height: 0.2, style: 'parlato', tail: 'nessuna' },
      ],
    })
  );
  assert.equal(readiness.ready, true);
  assert.equal(readiness.warnings.filter((warning) => /300 DPI/.test(warning)).length, 1);
  assert.equal(readiness.warnings.filter((warning) => /orizzontali/.test(warning)).length, 1);
});

test('getComicPageReadiness warns for an approved incomplete page', () => {
  const readiness = getComicPageReadiness(makePage({ status: 'approvata' }));
  assert.equal(readiness.ready, false);
  assert.equal(readiness.warnings.filter((warning) => /approvata/.test(warning)).length, 1);
});

test('estimateComicPrintPages enforces the 24 page minimum and even pages', () => {
  assert.equal(estimateComicPrintPages(1), COMIC_MIN_PRINT_PAGES);
  assert.equal(estimateComicPrintPages(20), 24);
  assert.equal(estimateComicPrintPages(30), 34);
  assert.equal(estimateComicPrintPages(48), 52);
  assert.equal(estimateComicPrintPages(100), 104);
  assert.equal(estimateComicPrintPages(0), 24);
});

test('getComicEpisodeLabel clamps and rounds', () => {
  assert.equal(getComicEpisodeLabel(0), 'Episodio 1');
  assert.equal(getComicEpisodeLabel(3), 'Episodio 3');
  assert.equal(getComicEpisodeLabel(3.6), 'Episodio 4');
});
