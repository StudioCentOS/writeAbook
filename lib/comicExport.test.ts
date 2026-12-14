import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { createInitialProjectState } from './editorial';
import { createEmptyComicPage, type ComicPage } from './comicModel';
import {
  COMIC_PACKAGE_README_FILE_NAME,
  buildComicPrintPackage,
  decodeBase64ToBytes,
  getComicExportExtension,
  getComicPackageFileName,
  parseComicImageDataUrl,
  type ComicImageLoader,
} from './comicExport';
import { KDP_MANIFEST_FILE_NAME, type KdpComicManifest } from './comicManifest';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x10, 0x20]);

function dataUrl(mimeType: string, bytes: Uint8Array): string {
  return 'data:' + mimeType + ';base64,' + Buffer.from(bytes).toString('base64');
}

function makeState(pages: ComicPage[]) {
  const state = createInitialProjectState({ id: 'book-1', authorName: 'Ada Rossi' });
  state.registry.workType = 'fumetto';
  state.registry.bookWorkingTitle = 'Onde Granata';
  state.registry.bookSubtitle = 'Volume uno';
  state.registry.comicSpec = { ...state.registry.comicSpec, pagesPerEpisode: 2 };
  state.chapters.push({
    id: 'cap-1',
    order: 1,
    title: 'Il porto',
    summary: 'Primo episodio.',
    content: '',
    status: 'proposta',
    missingDetails: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  state.pages.push(...pages);
  return state;
}

function makePage(id: string, order: number, overrides: Partial<ComicPage> = {}): ComicPage {
  return {
    ...createEmptyComicPage({
      bookId: 'book-1',
      ownerId: 'owner-1',
      chapterId: 'cap-1',
      order,
      title: 'Tavola ' + order,
      nowIso: '2026-01-01T00:00:00.000Z',
    }),
    id,
    imageAssetId: 'asset-' + id,
    imageWidthPx: 1838,
    imageHeightPx: 2775,
    ...overrides,
  };
}

function loaderFrom(map: Record<string, string>): ComicImageLoader {
  return async (_bookId: string, pageId: string) =>
    map[pageId] ? { mimeType: 'image/png', dataUrl: map[pageId] } : null;
}

test('getComicExportExtension maps mime types and falls back to png', () => {
  assert.equal(getComicExportExtension('image/png'), 'png');
  assert.equal(getComicExportExtension('image/jpeg'), 'jpg');
  assert.equal(getComicExportExtension('IMAGE/WEBP'), 'webp');
  assert.equal(getComicExportExtension('image/gif'), 'png');
  assert.equal(getComicExportExtension(''), 'png');
});

test('parseComicImageDataUrl decodes base64 and rejects invalid input', () => {
  const parsed = parseComicImageDataUrl(dataUrl('image/png', PNG_BYTES));
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/png');
  assert.deepEqual(Array.from(parsed.bytes), Array.from(PNG_BYTES));
  assert.equal(parseComicImageDataUrl('http://example.com/a.png'), null);
  assert.equal(parseComicImageDataUrl('data:image/png;base64,'), null);
});

test('decodeBase64ToBytes ignores whitespace', () => {
  const bytes = decodeBase64ToBytes(' AAEC\nAw== ');
  assert.deepEqual(Array.from(bytes), [0, 1, 2, 3]);
});

test('buildComicPrintPackage writes manifest, images and readme', async () => {
  const state = makeState([
    makePage('p1', 1),
    makePage('p2', 2),
  ]);

  const result = await buildComicPrintPackage({
    state,
    loadImage: loaderFrom({
      p1: dataUrl('image/png', PNG_BYTES),
      p2: dataUrl('image/jpeg', JPEG_BYTES),
    }),
    generatedAt: '2026-01-02T00:00:00.000Z',
  });

  assert.deepEqual(result.missingPageIds, []);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(
    result.manifest.pages.map((page) => page.image),
    ['pages/ep01-p001.png', 'pages/ep01-p002.jpg']
  );
  assert.deepEqual(
    result.manifest.pages.map((page) => page.imageExtension),
    ['png', 'jpg']
  );

  const zip = await JSZip.loadAsync(result.bytes);
  const names = Object.keys(zip.files)
    .filter((name) => !zip.files[name].dir)
    .sort();
  assert.deepEqual(names, [
    'LEGGIMI.txt',
    'kdp-manifest.v1.json',
    'pages/ep01-p001.png',
    'pages/ep01-p002.jpg',
  ]);

  const manifestFile = await zip.file(KDP_MANIFEST_FILE_NAME)!.async('string');
  const manifest = JSON.parse(manifestFile) as KdpComicManifest;
  assert.equal(manifest.metadata.title, 'Onde Granata');
  assert.equal(manifest.metadata.author, 'Ada Rossi');
  assert.equal(manifest.checks.pageCount, 2);

  const pngFile = await zip.file('pages/ep01-p001.png')!.async('uint8array');
  assert.deepEqual(Array.from(pngFile), Array.from(PNG_BYTES));

  const readme = await zip.file(COMIC_PACKAGE_README_FILE_NAME)!.async('string');
  assert.match(readme, /Onde Granata/);
  assert.match(readme, /Tavole: 2/);
  assert.match(readme, /Pagine di stampa: 24/);
});

test('buildComicPrintPackage reports pages without an image', async () => {
  const state = makeState([makePage('p1', 1), makePage('p2', 2)]);

  const result = await buildComicPrintPackage({
    state,
    loadImage: loaderFrom({ p1: dataUrl('image/png', PNG_BYTES) }),
  });

  assert.deepEqual(result.missingPageIds, ['p2']);
  const zip = await JSZip.loadAsync(result.bytes);
  assert.equal(zip.file('pages/ep01-p002.png'), null);
  const readme = await zip.file(COMIC_PACKAGE_README_FILE_NAME)!.async('string');
  assert.match(readme, /Tavole senza immagine nel pacchetto/);
  assert.match(readme, /- p2/);
});

test('buildComicPrintPackage survives a loader that throws', async () => {
  const state = makeState([makePage('p1', 1)]);

  const result = await buildComicPrintPackage({
    state,
    loadImage: async () => {
      throw new Error('IndexedDB non disponibile');
    },
  });

  assert.deepEqual(result.missingPageIds, ['p1']);
  assert.ok(result.manifest.checks.warnings.some((warning) => /immagine/i.test(warning)));
});

test('getComicPackageFileName builds a safe slug and volume suffix', () => {
  assert.equal(
    getComicPackageFileName('Onde Granata — Città & Mare', 2),
    'onde-granata-citta-mare-volume-2-stampa.zip'
  );
  assert.equal(getComicPackageFileName('', 0), 'fumetto-volume-1-stampa.zip');
  assert.equal(getComicPackageFileName('   ', 1), 'fumetto-volume-1-stampa.zip');
});
