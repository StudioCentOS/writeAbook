---
modello: auto
tipo: file
file:
  - lib/comicAssetStorage.ts
  - lib/comicAssetStorage.test.ts
---
GOAL: store comic page images in IndexedDB, never in Firestore, with pure helpers that run in Node.

CONTEXT
The browser app already uses this pattern in `lib/coverStorage.ts`: open an IndexedDB database lazily, fall back to an in-memory `Map` when `window.indexedDB` is missing, and expose `load`, `save`, `delete` functions. Follow the same style. The comic page image is a base64 data URL produced by the browser file picker or a canvas export. Firestore only keeps the page metadata and the image hash.

STEPS
1. Create `lib/comicAssetStorage.ts` with exactly these exports:

```ts
export const COMIC_ASSET_DB_NAME = 'writeAbook_comic_assets_v1';
export const COMIC_ASSET_STORE_NAME = 'pages';
export const COMIC_ASSET_MAX_DATA_URL_LENGTH = 32_000_000;

export type ComicImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ComicPageAsset {
  bookId: string;
  pageId: string;
  fileName: string;
  mimeType: ComicImageMimeType;
  widthPx: number;
  heightPx: number;
  dataUrl: string;
  updatedAt: string;
}

export function buildComicPageAssetKey(bookId: string, pageId: string): string;
export function parseComicImageDataUrl(dataUrl: string): { mimeType: ComicImageMimeType; base64: string } | null;
export function guessComicImageMimeType(fileName: string): ComicImageMimeType | null;
export function validateComicPageAsset(asset: ComicPageAsset, maxDataUrlLength?: number): string[];
export async function loadComicPageAsset(bookId: string, pageId: string): Promise<ComicPageAsset | null>;
export async function saveComicPageAsset(asset: ComicPageAsset): Promise<void>;
export async function deleteComicPageAsset(bookId: string, pageId: string): Promise<void>;
export async function listComicPageAssets(bookId: string): Promise<ComicPageAsset[]>;
export async function clearComicAssetsForBook(bookId: string): Promise<void>;
export async function readComicImageDimensions(dataUrl: string): Promise<{ widthPx: number; heightPx: number }>;
```

2. Implement the pure helpers with these exact rules:
- `buildComicPageAssetKey` trims both arguments. If either one does not match `/^[a-zA-Z0-9_-]{1,128}$/`, return `''`. Otherwise return `bookId + '/' + pageId`.
- `parseComicImageDataUrl` accepts only `data:image/png;base64,`, `data:image/jpeg;base64,` and `data:image/webp;base64,` (lowercase). The payload must be non-empty and match `/^[A-Za-z0-9+/]+={0,2}$/`. Return `{ mimeType, base64 }`; return `null` for anything else.
- `guessComicImageMimeType` reads the extension case-insensitively: `png` gives `image/png`, `jpg` and `jpeg` give `image/jpeg`, `webp` gives `image/webp`; everything else gives `null`.
- `validateComicPageAsset` returns an array of Italian messages. Empty array means valid. Rules, in this order: invalid `bookId` gives `'Identificativo libro non valido.'`; invalid `pageId` gives `'Identificativo pagina non valido.'`; empty or longer than 200 `fileName` gives `'Nome file mancante.'`; `mimeType` outside the three allowed values gives `'Formato immagine non supportato.'`; `widthPx` or `heightPx` not an integer between 1 and 30000 gives `'Dimensioni immagine non valide.'`; `dataUrl.length > maxDataUrlLength` (default `COMIC_ASSET_MAX_DATA_URL_LENGTH`) gives `'Immagine troppo grande.'`; `parseComicImageDataUrl` returning `null` or a different mime type gives `'Contenuto immagine non valido.'`; empty `updatedAt` gives `'Data di aggiornamento mancante.'`.
- `readComicImageDimensions` returns `{ widthPx: 0, heightPx: 0 }` when `typeof window === 'undefined'`. Otherwise create a `window.Image`, resolve `naturalWidth` and `naturalHeight` on load, resolve `0, 0` on error, and set `src = dataUrl`.

3. Implement the storage functions with these exact rules:
- A module-level `Map<string, ComicPageAsset>` memory fallback is read first by `loadComicPageAsset` and written by `saveComicPageAsset`.
- Open the database lazily with `window.indexedDB.open(COMIC_ASSET_DB_NAME, 1)`, create the object store `COMIC_ASSET_STORE_NAME` in `onupgradeneeded`, and resolve `null` on any error.
- `saveComicPageAsset` calls `validateComicPageAsset` first and throws `new Error(errors.join(' '))` when the list is not empty. It stores the asset under `buildComicPageAssetKey(asset.bookId, asset.pageId)`.
- `listComicPageAssets` returns the assets of one book sorted by `pageId`, using a cursor over the key range from `bookId + '/'` to `bookId + '/\uffff'`. In the memory-only case filter the map keys by the same prefix.
- `clearComicAssetsForBook` deletes every key with the book prefix.
- `deleteComicPageAsset` and `clearComicAssetsForBook` never throw when the database is missing.

4. Create `lib/comicAssetStorage.test.ts` with this header:

```ts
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
  type ComicPageAsset,
} from './comicAssetStorage';
```

5. Add these tests:
- `buildComicPageAssetKey accepts safe ids`: `buildComicPageAssetKey(' book_1 ', 'page-2') === 'book_1/page-2'`; `buildComicPageAssetKey('', 'p') === ''`; `buildComicPageAssetKey('b', 'p/x') === ''`; `buildComicPageAssetKey('b', 'x'.repeat(129)) === ''`.
- `parseComicImageDataUrl accepts the three formats`: valid png, jpeg and webp payloads return the matching `mimeType` and the base64 text; `data:text/plain;base64,QQ==` returns `null`; `data:image/png,abc` returns `null`; `data:image/png;base64,` returns `null`; `data:image/gif;base64,QQ==` returns `null`.
- `guessComicImageMimeType reads the extension`: `'tavola.PNG'`, `'x.jpg'`, `'x.jpeg'`, `'x.webp'` give the matching mime; `'x.gif'`, `'x'`, `''` give `null`.
- `validateComicPageAsset reports every problem`: build a valid asset helper `makeAsset(overrides: Partial<ComicPageAsset> = {}): ComicPageAsset` with `bookId: 'book-1'`, `pageId: 'page-1'`, `fileName: 'tavola.png'`, `mimeType: 'image/png'`, `widthPx: 1838`, `heightPx: 2775`, `dataUrl: 'data:image/png;base64,QUJD'`, `updatedAt: '2026-01-01T00:00:00.000Z'`. Assert `validateComicPageAsset(makeAsset())` deep-equals `[]`. Assert the message `'Identificativo libro non valido.'` appears for `bookId: 'bad id'`; `'Dimensioni immagine non valide.'` for `widthPx: 0`; `'Formato immagine non supportato.'` for `mimeType: 'image/gif' as ComicImageMimeType`; `'Contenuto immagine non valido.'` for `dataUrl: 'data:image/png,abc'`; `'Immagine troppo grande.'` for `validateComicPageAsset(makeAsset(), 10)`; `'Data di aggiornamento mancante.'` for `updatedAt: ''`.
- `save, list, load and delete a comic asset in memory`: in Node the memory fallback is the storage. `await saveComicPageAsset(makeAsset())`; `const loaded = await loadComicPageAsset('book-1', 'page-1')`; assert `loaded?.dataUrl === 'data:image/png;base64,QUJD'`; `const list = await listComicPageAssets('book-1')`; assert one entry with `pageId === 'page-1'`; `await deleteComicPageAsset('book-1', 'page-1')`; assert `await loadComicPageAsset('book-1', 'page-1') === null`.
- `save rejects an invalid asset`: `await assert.rejects(saveComicPageAsset(makeAsset({ bookId: 'bad id' })), /Identificativo libro non valido/);`.
- `clearComicAssetsForBook removes only that book`: save `book-1/page-1` and `book-2/page-2`; call `clearComicAssetsForBook('book-1')`; assert `listComicPageAssets('book-1')` is empty and `listComicPageAssets('book-2')` still has one entry.
- `COMIC_ASSET_MAX_DATA_URL_LENGTH is a positive number`: `assert.ok(COMIC_ASSET_MAX_DATA_URL_LENGTH >= 1_000_000)`.

6. Do nothing else.

CHECK
- Both files exist.
- `lib/comicAssetStorage.test.ts` imports `test` from `node:test` and `assert` from `node:assert/strict`.
- The exported names and signatures match step 1 exactly.
- The only files created or changed are `lib/comicAssetStorage.ts` and `lib/comicAssetStorage.test.ts`.
