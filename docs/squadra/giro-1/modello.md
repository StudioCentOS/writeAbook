---
modello: auto
tipo: file
file:
  - lib/comicModel.test.ts
leggi:
  - lib/comicModel.ts
---
GOAL: write the Node test suite for the existing comic data model.

CONTEXT
`lib/comicModel.ts` exists and is read-only for you. It exports these functions: `getWorkType`, `normalizeComicSpec`, `clampNumber`, `clampUnit`, `clampText`, `createComicId`, `createEmptyComicPage`, `normalizeComicPage`, `normalizeComicPages`, `compareComicPages`, `sortComicPages`, `resequenceComicPages`, `getComicPagePrintFileName`, `getComicPagePixelDpi`, `getComicPageReadiness`, `estimateComicPrintPages`, `getComicEpisodeLabel`. Constants: `DEFAULT_COMIC_SPEC`, `COMIC_MIN_PRINT_PAGES` (24), `COMIC_MAX_BALLOONS_PER_PAGE` (40), `COMIC_MAX_CAPTIONS_PER_PAGE` (10), `COMIC_MAX_SFX_PER_PAGE` (20).

The project uses `node:test` and `node:assert/strict`, run with `jiti`. There is no vitest and no jest-dom.

STEPS
1. Create `lib/comicModel.test.ts` starting exactly with:

```ts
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
```

2. Add a local helper `function makePage(overrides: Partial<ComicPage> = {}): ComicPage` that starts from `createEmptyComicPage({ bookId: 'book-1', ownerId: 'owner-1', chapterId: 'cap-1', order: 1, title: 'Tavola', nowIso: '2026-01-01T00:00:00.000Z' })` and spreads `overrides`.

3. Add these tests, with these names and assertions:

- `getWorkType maps only fumetto to fumetto`: `getWorkType('fumetto') === 'fumetto'`; `getWorkType('libro') === 'libro'`; `getWorkType(undefined) === 'libro'`; `getWorkType('romanzo') === 'libro'`.
- `normalizeComicSpec fills defaults and clamps values`: `normalizeComicSpec(undefined)` deep-equals `DEFAULT_COMIC_SPEC`; `normalizeComicSpec({ dpi: 999 }).dpi === 600`; `normalizeComicSpec({ dpi: 10 }).dpi === 72`; `normalizeComicSpec({ bleedMm: 20 }).bleedMm === 10`; `normalizeComicSpec({ pagesPerEpisode: 0 }).pagesPerEpisode === 1`; `normalizeComicSpec({ readingDirection: 'rtl' }).readingDirection === 'rtl'`; `normalizeComicSpec({ colorMode: 'x' }).colorMode === 'colore'`; `normalizeComicSpec({ volumeNumber: 200 }).volumeNumber === 99`.
- `clampNumber rejects non-finite values and clamps`: `clampNumber('12', 0, 10, 5) === 10`; `clampNumber(Number.NaN, 0, 10, 5) === 5`; `clampNumber(undefined, 0, 10, 5) === 5`; `clampNumber(3, 0, 10, 5) === 3`.
- `clampUnit clamps to the page`: `clampUnit(-1) === 0`; `clampUnit(2) === 1`; `clampUnit('x') === 0.5`; `clampUnit('0.25') === 0.25`.
- `clampText trims, slices and rejects non-strings`: `clampText('  ciao  ') === 'ciao'`; `clampText('abcdef', 3) === 'abc'`; `clampText(null) === ''`; `clampText(42) === ''`; `clampText('x'.repeat(700)).length === 600`.
- `createComicId prefixes and caps the id`: `createComicId('page').startsWith('page-')`; `createComicId('page').length <= 128`; two calls are different.
- `createEmptyComicPage builds a draft page`: assert `id.startsWith('page-')`, `bookId === 'book-1'`, `chapterId === 'cap-1'`, `order === 1`, `title === 'Tavola'`, `status === 'bozza'`, `imageAssetId === ''`, `balloons.length === 0`, `captions.length === 0`, `sfx.length === 0`, `createdAt === '2026-01-01T00:00:00.000Z'`.
- `normalizeComicPage rejects pages without identity`: with `{}`, `{ id: 'p' }`, and `{ id: 'p', bookId: 'b', ownerId: 'o' }` (no chapterId) assert `normalizeComicPage(value) === null`.
- `normalizeComicPage clamps a full page`: build a raw object with `id: 'p1'`, `bookId: 'b1'`, `ownerId: 'o1'`, `chapterId: 'c1'`, `order: 0`, `imageWidthPx: 99999`, `imageHeightPx: -5`, `imageSha256: 'a'.repeat(80)`, `status: 'strano'`, `balloons: []`, `captions: []`, `sfx: []`. Assert `order === 1`, `imageWidthPx === 30000`, `imageHeightPx === 0`, `imageSha256.length === 64`, `status === 'bozza'`.
- `normalizeComicPage drops empty text and caps lists`: build a raw page with 50 balloons where the first has `text: 'Ciao'` and the rest have `text: ''`, 12 captions where the first has `text: 'Didascalia'` and the rest have `text: ''`, and 25 sfx where the first has `text: 'BOOM'` and the rest have `text: ''`. Assert `balloons.length === 1`, `captions.length === 1`, `sfx.length === 1`.
- `normalizeComicPage clamps balloon geometry and enums`: one balloon with `{ text: 'Ehi', x: 2, y: -1, width: 5, height: 0, style: 'strano', tail: 'strano' }`. Assert `x === 1`, `y === 0`, `width === 0.9`, `height === 0.03`, `style === 'parlato'`, `tail === 'nessuna'`.
- `normalizeComicPage keeps valid balloon values`: one balloon with `{ id: 'b1', speaker: 'Ana', text: 'Ehi', x: 0.25, y: 0.75, width: 0.4, height: 0.2, style: 'urlo', tail: 'basso' }`. Assert the same values survive.
- `normalizeComicPages sorts by chapter then order`: pass three valid raw pages: chapter `c2` order `1`, chapter `c1` order `2`, chapter `c1` order `1`. Assert the ids come out in this order: `c1-order-1`, `c1-order-2`, `c2-order-1`. Also assert `normalizeComicPages('x')` deep-equals `[]`.
- `sortComicPages does not mutate its input`: build two pages, keep a copy of the original ids, call `sortComicPages`, assert the original array is unchanged and the result is sorted.
- `resequenceComicPages renumbers only one chapter`: pages `a` (cap-1, order 4), `b` (cap-1, order 9), `c` (cap-2, order 1). Result must contain 3 pages, `a.order === 1`, `b.order === 2`, `c.order === 1`.
- `getComicPagePrintFileName pads episode and page`: `getComicPagePrintFileName(1, 1) === 'pages/ep01-p001.png'`; `getComicPagePrintFileName(12, 345) === 'pages/ep12-p345.png'`.
- `getComicPagePixelDpi reports 300 for the 6x9 bleed canvas`: `Math.round(getComicPagePixelDpi({ imageWidthPx: 1838, imageHeightPx: 2775 })) === 300`; `getComicPagePixelDpi({ imageWidthPx: 0, imageHeightPx: 0 }) === 0`.
- `getComicPageReadiness blocks a page without art`: `const readiness = getComicPageReadiness(makePage())`; assert `ready === false` and `blocking` contains `'Manca la tavola.'`.
- `getComicPageReadiness warns below 300 DPI and out of bounds`: take `makePage({ imageAssetId: 'asset-1', imageWidthPx: 900, imageHeightPx: 1400, balloons: [{ id: 'b1', speaker: '', text: 'Ehi', x: 0.95, y: 0.5, width: 0.4, height: 0.2, style: 'parlato', tail: 'nessuna' }] })`. Assert `ready === true`; `warnings` has one entry matching `/300 DPI/` and one matching `/orizzontali/`.
- `getComicPageReadiness warns for an approved incomplete page`: `makePage({ status: 'approvata' })`; assert `ready === false` and `warnings` has one entry matching `/approvata/`.
- `estimateComicPrintPages enforces the 24 page minimum and even pages`: `estimateComicPrintPages(1) === COMIC_MIN_PRINT_PAGES`; `estimateComicPrintPages(20) === 24`; `estimateComicPrintPages(30) === 34`; `estimateComicPrintPages(48) === 52`; `estimateComicPrintPages(100) === 104`; `estimateComicPrintPages(0) === 24`.
- `getComicEpisodeLabel clamps and rounds`: `getComicEpisodeLabel(0) === 'Episodio 1'`; `getComicEpisodeLabel(3) === 'Episodio 3'`; `getComicEpisodeLabel(3.6) === 'Episodio 4'`.

4. Do nothing else.

CHECK
- `lib/comicModel.test.ts` exists and imports `test` from `node:test` and `assert` from `node:assert/strict`.
- Every test name above is present exactly once.
- The only file created or changed is `lib/comicModel.test.ts`.
