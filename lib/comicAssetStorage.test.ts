import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMIC_ASSET_MAX_DATA_URL_LENGTH,
  buildComicPageAssetKey,
  clearComicAssetsForBook,
  deleteComicPageAsset,
  guessComicImageMimeType,
  listComicPageAssets,
  loadComicPageAsset,
  parseComicImageDataUrl,
  saveComicPageAsset,
  validateComicPageAsset,
  type ComicImageMimeType,
  type ComicPageAsset,
} from './comicAssetStorage';

function makeAsset(overrides: Partial<ComicPageAsset> = {}): ComicPageAsset {
  return {
    bookId: 'book-1',
    pageId: 'page-1',
    fileName: 'tavola.png',
    mimeType: 'image/png',
    widthPx: 1838,
    heightPx: 2775,
    dataUrl: 'data:image/png;base64,QUJD',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('buildComicPageAssetKey accepts safe ids', () => {
  assert.equal(buildComicPageAssetKey(' book_1 ', 'page-2'), 'book_1/page-2');
  assert.equal(buildComicPageAssetKey('', 'p'), '');
  assert.equal(buildComicPageAssetKey('b', 'p/x'), '');
  assert.equal(buildComicPageAssetKey('b', 'x'.repeat(129)), '');
});

test('parseComicImageDataUrl accepts the three formats', () => {
  assert.deepEqual(parseComicImageDataUrl('data:image/png;base64,QUJD'), {
    mimeType: 'image/png',
    base64: 'QUJD',
  });
  assert.deepEqual(parseComicImageDataUrl('data:image/jpeg;base64,QUJD'), {
    mimeType: 'image/jpeg',
    base64: 'QUJD',
  });
  assert.deepEqual(parseComicImageDataUrl('data:image/webp;base64,QUJD'), {
    mimeType: 'image/webp',
    base64: 'QUJD',
  });
  assert.equal(parseComicImageDataUrl('data:text/plain;base64,QQ=='), null);
  assert.equal(parseComicImageDataUrl('data:image/png,abc'), null);
  assert.equal(parseComicImageDataUrl('data:image/png;base64,'), null);
  assert.equal(parseComicImageDataUrl('data:image/gif;base64,QQ=='), null);
});

test('guessComicImageMimeType reads the extension', () => {
  assert.equal(guessComicImageMimeType('tavola.PNG'), 'image/png');
  assert.equal(guessComicImageMimeType('x.jpg'), 'image/jpeg');
  assert.equal(guessComicImageMimeType('x.jpeg'), 'image/jpeg');
  assert.equal(guessComicImageMimeType('x.webp'), 'image/webp');
  assert.equal(guessComicImageMimeType('x.gif'), null);
  assert.equal(guessComicImageMimeType('x'), null);
  assert.equal(guessComicImageMimeType(''), null);
});

test('validateComicPageAsset reports every problem', () => {
  assert.deepEqual(validateComicPageAsset(makeAsset()), []);
  assert.ok(
    validateComicPageAsset(makeAsset({ bookId: 'bad id' })).includes(
      'Identificativo libro non valido.',
    ),
  );
  assert.ok(
    validateComicPageAsset(makeAsset({ widthPx: 0 })).includes('Dimensioni immagine non valide.'),
  );
  assert.ok(
    validateComicPageAsset(makeAsset({ mimeType: 'image/gif' as unknown as ComicImageMimeType })).includes(
      'Formato immagine non supportato.',
    ),
  );
  assert.ok(
    validateComicPageAsset(makeAsset({ dataUrl: 'data:image/png,abc' })).includes(
      'Contenuto immagine non valido.',
    ),
  );
  assert.ok(validateComicPageAsset(makeAsset(), 10).includes('Immagine troppo grande.'));
  assert.ok(
    validateComicPageAsset(makeAsset({ updatedAt: '' })).includes(
      'Data di aggiornamento mancante.',
    ),
  );
});

test('save, list, load and delete a comic asset in memory', async () => {
  await saveComicPageAsset(makeAsset());
  const loaded = await loadComicPageAsset('book-1', 'page-1');
  assert.equal(loaded?.dataUrl, 'data:image/png;base64,QUJD');
  const list = await listComicPageAssets('book-1');
  assert.equal(list.length, 1);
  const [entry] = list;
  assert.equal(entry?.pageId, 'page-1');
  await deleteComicPageAsset('book-1', 'page-1');
  assert.equal(await loadComicPageAsset('book-1', 'page-1'), null);
});

test('save rejects an invalid asset', async () => {
  await assert.rejects(
    saveComicPageAsset(makeAsset({ bookId: 'bad id' })),
    /Identificativo libro non valido/,
  );
});

test('clearComicAssetsForBook removes only that book', async () => {
  await saveComicPageAsset(makeAsset({ bookId: 'book-1', pageId: 'page-1' }));
  await saveComicPageAsset(makeAsset({ bookId: 'book-2', pageId: 'page-2' }));
  await clearComicAssetsForBook('book-1');
  assert.deepEqual(await listComicPageAssets('book-1'), []);
  const bookTwo = await listComicPageAssets('book-2');
  assert.equal(bookTwo.length, 1);
  const [remaining] = bookTwo;
  assert.equal(remaining?.pageId, 'page-2');
});

test('COMIC_ASSET_MAX_DATA_URL_LENGTH is a positive number', () => {
  assert.ok(COMIC_ASSET_MAX_DATA_URL_LENGTH >= 1_000_000);
});
