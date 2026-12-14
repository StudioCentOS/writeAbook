---
modello: auto
tipo: file
file:
  - firestore.rules
  - firebase-blueprint.json
---
GOAL: allow comic projects and the `books/{bookId}/pages` subcollection in Firestore.

CONTEXT
`firestore.rules` uses an explicit allowlist: every field written to a document must be listed in `hasOnly`. The new comic data adds two fields to the book document (`workType` and `comicSpec`) and a new subcollection `books/{bookId}/pages/{pageId}`. `firebase-blueprint.json` documents the same schema. The application already writes these exact shapes.

STEPS
1. In `firestore.rules`, add this function immediately after the closing brace of `isValidBookProject`:

```text
    function isValidComicSpec(spec) {
      return spec is map &&
        spec.keys().hasOnly([
          'trimSize', 'bleedMm', 'dpi', 'readingDirection',
          'colorMode', 'volumeNumber', 'pagesPerEpisode'
        ]) &&
        spec.trimSize in ['6x9'] &&
        spec.bleedMm is number && spec.bleedMm >= 0 && spec.bleedMm <= 10 &&
        spec.dpi is int && spec.dpi >= 72 && spec.dpi <= 600 &&
        spec.readingDirection in ['ltr', 'rtl'] &&
        spec.colorMode in ['colore', 'bianco_nero'] &&
        spec.volumeNumber is int && spec.volumeNumber >= 1 && spec.volumeNumber <= 99 &&
        spec.pagesPerEpisode is int && spec.pagesPerEpisode >= 1 && spec.pagesPerEpisode <= 200;
    }
```

2. In `isValidBookProject`, replace this exact line inside the second `hasOnly` list:

```text
          'seriesName', 'volumeNumber', 'projectFormat', 'coverTheme', 'coverMotif',
```

with this exact line:

```text
          'seriesName', 'volumeNumber', 'projectFormat', 'workType', 'comicSpec', 'coverTheme', 'coverMotif',
```

3. In `isValidBookProject`, insert these two lines immediately after the `projectFormat` validation line (the line that starts with `(!('projectFormat' in data)`):

```text
        (!('workType' in data) || data.workType in ['libro', 'fumetto']) &&
        (!('comicSpec' in data) || isValidComicSpec(data.comicSpec)) &&
```

4. In the two `affectedKeys().hasOnly([...])` lists of the book `allow update`, replace every occurrence of this exact text:

```text
              'projectFormat', 'coverTheme', 'coverMotif', 'coverTagline',
```

with this exact text:

```text
              'projectFormat', 'workType', 'comicSpec', 'coverTheme', 'coverMotif', 'coverTagline',
```

The same replacement applies to the second list, which uses the same indentation and text.

5. In `firestore.rules`, add this function immediately after the closing brace of `isValidBookChapter`:

```text
    function isValidComicPage(data, bookId) {
      return data.keys().hasAll([
          'bookId', 'ownerId', 'chapterId', 'order', 'title',
          'imageAssetId', 'imageWidthPx', 'imageHeightPx', 'imageSha256',
          'status', 'balloons', 'captions', 'sfx', 'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'bookId', 'ownerId', 'chapterId', 'order', 'title',
          'imageAssetId', 'imageWidthPx', 'imageHeightPx', 'imageSha256',
          'status', 'balloons', 'captions', 'sfx', 'createdAt', 'updatedAt'
        ]) &&
        isValidId(data.bookId) &&
        data.bookId == bookId &&
        isValidId(data.ownerId) &&
        isValidId(data.chapterId) &&
        data.order is int && data.order >= 1 && data.order <= 500 &&
        isValidString(data.title, 0, 200) &&
        isValidString(data.imageAssetId, 0, 128) &&
        data.imageWidthPx is int && data.imageWidthPx >= 0 && data.imageWidthPx <= 30000 &&
        data.imageHeightPx is int && data.imageHeightPx >= 0 && data.imageHeightPx <= 30000 &&
        isValidString(data.imageSha256, 0, 64) &&
        data.status in ['bozza', 'pronta', 'approvata'] &&
        isValidBoundedList(data.balloons, 40) &&
        (data.balloons.size() == 0 || data.balloons[0] is map) &&
        isValidBoundedList(data.captions, 10) &&
        (data.captions.size() == 0 || data.captions[0] is map) &&
        isValidBoundedList(data.sfx, 20) &&
        (data.sfx.size() == 0 || data.sfx[0] is map) &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }
```

6. In `firestore.rules`, add this match block immediately after the closing brace of the `match /chapters/{chapterId}` block and before `match /sources/{sourceId}`:

```text
      match /pages/{pageId} {
        allow get: if isSignedIn() && isValidId(bookId) && isValidId(pageId) && canAccessParentBook(bookId);
        allow list: if isSignedIn() && isValidId(bookId) && canAccessParentBook(bookId);

        allow create: if isSignedIn() &&
          isValidId(bookId) &&
          isValidId(pageId) &&
          isValidComicPage(incoming(), bookId) &&
          incoming().ownerId == request.auth.uid &&
          incoming().createdAt == request.time &&
          incoming().updatedAt == request.time &&
          canAccessParentBook(bookId);

        allow update: if isSignedIn() &&
          isValidId(bookId) &&
          isValidId(pageId) &&
          isValidComicPage(incoming(), bookId) &&
          canAccessParentBook(bookId) &&
          incoming().bookId == existing().bookId &&
          incoming().ownerId == existing().ownerId &&
          incoming().createdAt == existing().createdAt &&
          incoming().updatedAt == request.time &&
          incoming().diff(existing()).affectedKeys().hasOnly([
            'chapterId', 'order', 'title', 'imageAssetId', 'imageWidthPx',
            'imageHeightPx', 'imageSha256', 'status', 'balloons', 'captions',
            'sfx', 'updatedAt'
          ]);

        allow delete: if isSignedIn() &&
          isValidId(bookId) &&
          isValidId(pageId) &&
          canAccessParentBook(bookId);
      }
```

7. In `firebase-blueprint.json`, inside the `BookProject` properties, insert this block immediately after the `projectFormat` property line:

```json
        "workType": { "type": "string", "enum": ["libro", "fumetto"] },
        "comicSpec": {
          "type": "object",
          "properties": {
            "trimSize": { "type": "string", "enum": ["6x9"] },
            "bleedMm": { "type": "number" },
            "dpi": { "type": "integer" },
            "readingDirection": { "type": "string", "enum": ["ltr", "rtl"] },
            "colorMode": { "type": "string", "enum": ["colore", "bianco_nero"] },
            "volumeNumber": { "type": "integer" },
            "pagesPerEpisode": { "type": "integer" }
          }
        },
```

8. In `firebase-blueprint.json`, insert this entity immediately after the closing brace of the `BookChapter` entity and before `"SourceEntry"`:

```json
    "ComicPage": {
      "title": "ComicPage",
      "description": "Tavola di un fumetto: immagine in IndexedDB o Drive e testi sovrapposti.",
      "type": "object",
      "properties": {
        "bookId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "ownerId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "chapterId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "order": { "type": "integer" },
        "title": { "type": "string", "maxLength": 200 },
        "imageAssetId": { "type": "string", "maxLength": 128 },
        "imageWidthPx": { "type": "integer" },
        "imageHeightPx": { "type": "integer" },
        "imageSha256": { "type": "string", "maxLength": 64 },
        "status": { "type": "string", "enum": ["bozza", "pronta", "approvata"] },
        "balloons": { "type": "array" },
        "captions": { "type": "array" },
        "sfx": { "type": "array" },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": [
        "bookId", "ownerId", "chapterId", "order", "title",
        "imageAssetId", "imageWidthPx", "imageHeightPx", "imageSha256",
        "status", "balloons", "captions", "sfx", "createdAt", "updatedAt"
      ]
    },
```

9. In `firebase-blueprint.json`, inside the `firestore` object, insert this path immediately after the `/books/{bookId}/chapters/{chapterId}` entry:

```json
    "/books/{bookId}/pages/{pageId}": {
      "schema": { "$ref": "#/entities/ComicPage" },
      "description": "Tavole del fumetto, ordinate per episodio e numero di pagina."
    },
```

10. Do nothing else.

CHECK
- The rules allow `workType` and `comicSpec` on the book document and keep the old field allowlist intact.
- The rules define `isValidComicSpec`, `isValidComicPage` and the `/pages/{pageId}` match block.
- `firebase-blueprint.json` parses as JSON and defines `ComicPage` and its Firestore path.
- The only files changed are `firestore.rules` and `firebase-blueprint.json`.
