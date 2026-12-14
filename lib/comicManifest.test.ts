import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KDP_MANIFEST_FILE_NAME,
  KDP_MANIFEST_SCHEMA,
  buildKdpComicManifest,
  serializeKdpComicManifest,
  validateKdpComicManifest,
  type ComicManifestChapter,
  type ComicManifestRegistry,
} from './comicManifest';
import { DEFAULT_COMIC_SPEC, createEmptyComicPage, type ComicPage } from './comicModel';

const registry: ComicManifestRegistry = {
  workType: 'fumetto',
  bookWorkingTitle: 'Onde Granata',
  bookSubtitle: 'Volume uno',
  authorName: 'Ada Rossi',
  seriesName: 'Onde',
  volumeNumber: 1,
  comicSpec: { ...DEFAULT_COMIC_SPEC, pagesPerEpisode: 8 },
};

const chapters: ComicManifestChapter[] = [
  { id: 'cap-2', order: 2, title: 'La tempesta', summary: 'Secondo episodio.' },
  { id: 'cap-1', order: 1, title: 'Il porto', summary: 'Primo episodio.' },
];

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
    imageAssetId: 'asset-1',
    imageWidthPx: 1838,
    imageHeightPx: 2775,
    imageSha256: 'a'.repeat(64),
    ...overrides,
  };
}

test('buildKdpComicManifest orders episodes and pages for print', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [
      makePage({ id: 'p2', chapterId: 'cap-1', order: 2, title: 'Seconda' }),
      makePage({ id: 'p3', chapterId: 'cap-2', order: 1, title: 'Terza' }),
      makePage({ id: 'p1', chapterId: 'cap-1', order: 1, title: 'Prima' }),
    ],
    generatedAt: '2026-01-02T00:00:00.000Z',
  });

  assert.equal(manifest.schema, KDP_MANIFEST_SCHEMA);
  assert.equal(manifest.generatedAt, '2026-01-02T00:00:00.000Z');
  assert.deepEqual(manifest.episodes.map((episode) => episode.id), ['cap-1', 'cap-2']);
  assert.deepEqual(manifest.episodes.map((episode) => episode.pageCount), [2, 1]);
  assert.deepEqual(manifest.pages.map((page) => page.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(
    manifest.pages.map((page) => page.image),
    ['pages/ep01-p001.png', 'pages/ep01-p002.png', 'pages/ep02-p001.png']
  );
  assert.deepEqual(manifest.pages.map((page) => page.episodeOrder), [1, 1, 2]);
});

test('buildKdpComicManifest uses 6x9 bleed dimensions and metadata fallbacks', () => {
  const manifest = buildKdpComicManifest({
    registry: {
      ...registry,
      bookWorkingTitle: '   ',
      authorName: '',
    },
    chapters: [],
    pages: [],
  });

  assert.equal(manifest.spec.pageWidthMm, 155.575);
  assert.equal(manifest.spec.pageHeightMm, 234.95);
  assert.equal(manifest.spec.trimSize, '6x9');
  assert.equal(manifest.spec.minPrintPages, 24);
  assert.equal(manifest.metadata.title, 'Nuovo Fumetto');
  assert.equal(manifest.metadata.author, 'Autore');
  assert.equal(manifest.metadata.language, 'it');
  assert.equal(manifest.workType, 'fumetto');
});

test('buildKdpComicManifest computes the print page checks', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [
      makePage({ id: 'p1', order: 1 }),
      makePage({ id: 'p2', order: 2 }),
      makePage({ id: 'p3', order: 3 }),
    ],
  });

  assert.equal(manifest.checks.pageCount, 3);
  assert.equal(manifest.checks.printPageCount, 24);
  assert.equal(manifest.checks.evenPageCount, true);
  assert.equal(manifest.checks.meetsMinPrintPages, true);
  assert.deepEqual(manifest.checks.missingImages, []);
});

test('buildKdpComicManifest reports missing images, low DPI and orphan pages', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [
      makePage({ id: 'ok', order: 1 }),
      makePage({ id: 'missing', order: 2, imageWidthPx: 0, imageHeightPx: 0 }),
      makePage({ id: 'low', order: 3, imageWidthPx: 900, imageHeightPx: 1400 }),
      makePage({ id: 'orphan', chapterId: 'cap-999', order: 1 }),
    ],
  });

  assert.deepEqual(manifest.checks.missingImages, ['missing']);
  assert.ok(manifest.checks.warnings.some((warning) => /immagine/i.test(warning)));
  assert.ok(manifest.checks.warnings.some((warning) => /300 DPI/i.test(warning)));
  assert.ok(manifest.checks.warnings.some((warning) => /episodio/i.test(warning)));
});

test('buildKdpComicManifest warns on duplicate print file names', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [
      makePage({ id: 'a', chapterId: 'cap-1', order: 1 }),
      makePage({ id: 'b', chapterId: 'cap-1', order: 1 }),
    ],
  });

  assert.ok(manifest.checks.warnings.some((warning) => /stesso nome file/i.test(warning)));
});

test('validateKdpComicManifest accepts a valid manifest', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [makePage()],
  });

  assert.deepEqual(validateKdpComicManifest(manifest), []);
});

test('validateKdpComicManifest reports schema, duplicate images and empty balloons', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [
      makePage({
        id: 'p1',
        order: 1,
        balloons: [
          {
            id: 'b1',
            speaker: 'Ana',
            text: 'Ehi',
            x: 0.5,
            y: 0.2,
            width: 0.2,
            height: 0.1,
            style: 'parlato',
            tail: 'nessuna',
          },
        ],
      }),
    ],
  });
  const broken = {
    ...manifest,
    schema: 'altro',
    pages: [
      manifest.pages[0],
      { ...manifest.pages[0], id: 'p2', balloons: [{ ...manifest.pages[0].balloons[0], text: '' }] },
    ],
  };

  const problems = validateKdpComicManifest(broken);
  assert.ok(problems.some((problem) => /Schema/.test(problem)));
  assert.ok(problems.some((problem) => /Percorso immagine ripetuto/.test(problem)));
  assert.ok(problems.some((problem) => /non ha testo/.test(problem)));
  assert.deepEqual(validateKdpComicManifest(null), ['Il manifest non è un oggetto JSON.']);
});

test('serializeKdpComicManifest writes stable JSON with a trailing newline', () => {
  const manifest = buildKdpComicManifest({
    registry,
    chapters,
    pages: [makePage()],
  });
  const text = serializeKdpComicManifest(manifest);

  assert.ok(text.endsWith('\n'));
  assert.deepEqual(JSON.parse(text), manifest);
  assert.equal(KDP_MANIFEST_FILE_NAME, 'kdp-manifest.v1.json');
});
