---
modello: auto
tipo: file
file:
  - lib/server/firestoreBookReader.ts
  - lib/server/firestoreBookReader.test.ts
---
GOAL: teach the server reader to load comic pages and the comic print settings.

CONTEXT
`lib/server/firestoreBookReader.ts` builds a `ProjectState` from Firestore REST. `ProjectState` now has `pages: ComicPage[]`, and `registry` now has `workType: 'libro' | 'fumetto'` and `comicSpec: ComicSpec`. `lib/comicModel.ts` exports `getWorkType`, `normalizeComicSpec`, `normalizeComicPages` and the type `ComicPage`. The page documents live in `books/{bookId}/pages/{pageId}` with the same field names as `ComicPage`.

STEPS
1. Add this import after the existing `../editorial` import:

```ts
import {
  getWorkType,
  normalizeComicPages,
  normalizeComicSpec,
  type ComicPage,
} from '../comicModel';
```

2. Add this exported mapper after `mapChapter`:

```ts
export function mapComicPageDocument(
  id: string,
  raw: Record<string, unknown>,
  now: string
): ComicPage | null {
  const page = normalizeComicPages([{ ...raw, id }])[0];
  if (!page) return null;
  return {
    ...page,
    createdAt: asIsoDate(raw.createdAt, page.createdAt || now),
    updatedAt: asIsoDate(raw.updatedAt, page.updatedAt || now),
  };
}
```

3. In `loadBookProjectState`, extend the parallel collection read from three to four collections:

```ts
  const [chapterDocs, sourceDocs, messageDocs, pageDocs] = await Promise.all([
    listCollection(parentPath, 'chapters', idToken),
    listCollection(parentPath, 'sources', idToken),
    listCollection(parentPath, 'messages', idToken),
    listCollection(parentPath, 'pages', idToken),
  ]);
```

4. In the `state: ProjectState = migrateProjectState({ ... })` object, add `pages` immediately after `chapters`:

```ts
    pages: pageDocs
      .map((item) => mapComicPageDocument(item.id, item.data, now))
      .filter((item): item is ComicPage => item !== null),
```

5. In the same `registry` object, add these two fields immediately after `...base.registry,`:

```ts
      workType: getWorkType(metadata.workType),
      comicSpec: normalizeComicSpec(metadata.comicSpec),
```

6. In `lib/server/firestoreBookReader.test.ts`, add these imports:

```ts
import { mapComicPageDocument } from './firestoreBookReader';
```

7. Add these tests at the end of `lib/server/firestoreBookReader.test.ts`:

```ts
test('mapComicPageDocument maps a Firestore page and clamps its order', () => {
  const page = mapComicPageDocument(
    'page-1',
    {
      bookId: 'book-1',
      ownerId: 'owner-1',
      chapterId: 'cap-1',
      order: 0,
      title: '  Tavola  ',
      imageAssetId: 'asset-1',
      imageWidthPx: 1838,
      imageHeightPx: 2775,
      imageSha256: 'a'.repeat(64),
      status: 'pronta',
      balloons: [],
      captions: [],
      sfx: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    '2026-01-03T00:00:00.000Z'
  );

  assert.ok(page);
  assert.equal(page.id, 'page-1');
  assert.equal(page.chapterId, 'cap-1');
  assert.equal(page.order, 1);
  assert.equal(page.title, 'Tavola');
  assert.equal(page.status, 'pronta');
  assert.equal(page.imageWidthPx, 1838);
  assert.equal(page.createdAt, '2026-01-01T00:00:00.000Z');
  assert.equal(page.updatedAt, '2026-01-02T00:00:00.000Z');
});

test('mapComicPageDocument rejects a page without chapter or book', () => {
  assert.equal(
    mapComicPageDocument('page-1', { bookId: 'book-1', ownerId: 'owner-1' }, '2026-01-01T00:00:00.000Z'),
    null
  );
  assert.equal(
    mapComicPageDocument('page-1', { chapterId: 'cap-1', ownerId: 'owner-1' }, '2026-01-01T00:00:00.000Z'),
    null
  );
});
```

8. Do nothing else.

CHECK
- The reader reads the `pages` collection and returns `pages` in the state.
- `registry.workType` and `registry.comicSpec` come from the book document.
- `mapComicPageDocument` is exported and has the two tests above.
- The only files changed are `lib/server/firestoreBookReader.ts` and `lib/server/firestoreBookReader.test.ts`.
