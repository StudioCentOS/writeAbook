---
modello: auto
tipo: file
file:
  - lib/server/bookMcpResources.ts
  - lib/server/bookMcpResources.test.ts
---
GOAL: expose comic pages as read-only MCP resources next to the existing book resources.

CONTEXT
`lib/server/bookMcpResources.ts` builds the read-only resources for the editorial MCP server. `ProjectState` now has `pages: ComicPage[]` and `registry.workType` is `'libro' | 'fumetto'`. Each comic page has `id`, `chapterId`, `order`, `title`, `imageAssetId`, `imageWidthPx`, `imageHeightPx`, `status`, and arrays `balloons`, `captions`, `sfx`. A balloon has `speaker` and `text`.

STEPS
1. In `buildBookResources`, add this resource immediately after the README resource object:

```ts
    {
      uri: "writeabook://books/" + bookId + "/tavole/index.md",
      name: "Indice delle tavole",
      description: "Elenco ordinato delle tavole del fumetto con episodio, stato e testi.",
      mimeType: "text/markdown",
    },
```

2. In the same function, add this spread immediately after the `...state.chapters.map(...)` spread:

```ts
    ...state.pages.map((page) => ({
      uri: "writeabook://books/" + bookId + "/tavole/" + encodeURIComponent(page.id) + ".md",
      name: "Tavola " + page.order + ": " + (page.title || "Senza titolo"),
      description: "Tavola in stato " + page.status + "; lettura soltanto.",
      mimeType: "text/markdown" as const,
    })),
```

3. In `readBookResource`, inside the README branch, add these two lines immediately after the `"**Fase corrente:** "` line:

```ts
      "**Tipo opera:** " + (state.registry.workType === "fumetto" ? "Fumetto" : "Libro"),
      "**Tavole:** " + state.pages.length,
```

4. In `readBookResource`, add this handler immediately before the existing `if (kind === "capitoli" && itemId === "index.md" ...)` handler:

```ts
  if (kind === "tavole" && itemId === "index.md" && segments.length === 3) {
    return [
      "# Tavole di " + getDisplayBookTitle(state.registry.bookWorkingTitle),
      "",
      ...state.pages.map((page) => {
        const chapter = state.chapters.find((entry) => entry.id === page.chapterId);
        const episode = chapter ? "Episodio " + chapter.order + ": " + chapter.title : "Senza episodio";
        return (
          "- [" + episode + ", tavola " + page.order + ". " + (page.title || "Senza titolo") + "](" +
          encodeURIComponent(page.id) + ".md), stato: " + page.status +
          ", dialoghi: " + page.balloons.length
        );
      }),
    ].join("\n");
  }
```

5. In `readBookResource`, add this handler immediately after the existing chapter markdown handler (the one that ends with `if (kind === "capitoli" && itemId && itemId.endsWith(".md") ...)`):

```ts
  if (kind === "tavole" && itemId && itemId.endsWith(".md") && segments.length === 3) {
    const pageId = itemId.slice(0, -3);
    const page = state.pages.find((entry) => entry.id === pageId);
    if (!page) return null;
    const chapter = state.chapters.find((entry) => entry.id === page.chapterId);
    const dialogue = page.balloons.map((balloon) =>
      "- " + (balloon.speaker ? balloon.speaker + ": " : "") + balloon.text
    );
    const captions = page.captions.map((caption) =>
      "- " + (caption.position === "basso" ? "In basso: " : "In alto: ") + caption.text
    );
    const effects = page.sfx.map((effect) => "- " + effect.text);

    return [
      "# Tavola " + page.order + ": " + (page.title || "Senza titolo"),
      "",
      "Episodio: " + (chapter ? "Episodio " + chapter.order + ": " + chapter.title : "Senza episodio"),
      "Stato: " + page.status,
      page.imageAssetId
        ? "Immagine: " + page.imageAssetId + " (" + page.imageWidthPx + " × " + page.imageHeightPx + " px)"
        : "_Tavola senza immagine._",
      "",
      "## Dialoghi",
      dialogue.length ? dialogue.join("\n") : "_Nessun dialogo._",
      "",
      "## Didascalie",
      captions.length ? captions.join("\n") : "_Nessuna didascalia._",
      "",
      "## Effetti",
      effects.length ? effects.join("\n") : "_Nessun effetto._",
    ].join("\n");
  }
```

6. In `lib/server/bookMcpResources.test.ts`, add this import at the top:

```ts
import { createEmptyComicPage } from "../comicModel";
```

7. Add these tests at the end of `lib/server/bookMcpResources.test.ts`:

```ts
test("comic pages appear as read-only tavole resources", () => {
  const state = createInitialProjectState({ id: "book_123" });
  state.registry.workType = "fumetto";
  state.chapters.push({
    id: "chapter_1",
    order: 1,
    title: "Il porto",
    summary: "Primo episodio",
    content: "",
    status: "proposta",
    missingDetails: [],
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  });
  const page = createEmptyComicPage({
    bookId: "book_123",
    ownerId: "owner_1",
    chapterId: "chapter_1",
    order: 2,
    title: "La partenza",
    nowIso: "2026-12-01T10:00:00.000Z",
  });
  page.imageAssetId = "asset_1";
  page.imageWidthPx = 1838;
  page.imageHeightPx = 2775;
  page.balloons.push({
    id: "balloon_1",
    speaker: "Ana",
    text: "Salpiamo adesso.",
    x: 0.5,
    y: 0.2,
    width: 0.3,
    height: 0.12,
    style: "parlato",
    tail: "basso",
  });
  state.pages.push(page);

  const resources = buildBookResources(state);
  assert.ok(resources.some((item) => item.uri === "writeabook://books/book_123/tavole/index.md"));
  assert.ok(
    resources.some((item) => item.uri === "writeabook://books/book_123/tavole/" + page.id + ".md")
  );
});

test("comic page resource renders the episode, the image and the dialogue", () => {
  const state = createInitialProjectState({ id: "book_123" });
  state.registry.workType = "fumetto";
  state.chapters.push({
    id: "chapter_1",
    order: 1,
    title: "Il porto",
    summary: "Primo episodio",
    content: "",
    status: "proposta",
    missingDetails: [],
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  });
  const page = createEmptyComicPage({
    bookId: "book_123",
    ownerId: "owner_1",
    chapterId: "chapter_1",
    order: 2,
    title: "La partenza",
    nowIso: "2026-12-01T10:00:00.000Z",
  });
  page.imageAssetId = "asset_1";
  page.imageWidthPx = 1838;
  page.imageHeightPx = 2775;
  page.balloons.push({
    id: "balloon_1",
    speaker: "Ana",
    text: "Salpiamo adesso.",
    x: 0.5,
    y: 0.2,
    width: 0.3,
    height: 0.12,
    style: "parlato",
    tail: "basso",
  });
  state.pages.push(page);

  const resource = readBookResource(
    state,
    "writeabook://books/book_123/tavole/" + page.id + ".md"
  );
  assert.match(resource ?? "", /Episodio 1: Il porto/);
  assert.match(resource ?? "", /asset_1/);
  assert.match(resource ?? "", /Ana: Salpiamo adesso\./);

  const index = readBookResource(state, "writeabook://books/book_123/tavole/index.md");
  assert.match(index ?? "", /La partenza/);
  assert.match(index ?? "", /dialoghi: 1/);
  assert.equal(
    readBookResource(state, "writeabook://books/other_book/tavole/" + page.id + ".md"),
    null
  );
});
```

8. Do nothing else.

CHECK
- `state.pages` is exposed as `tavole/index.md` and one resource per page.
- The page resource shows episode, image, dialogue, captions and effects.
- The only files changed are `lib/server/bookMcpResources.ts` and `lib/server/bookMcpResources.test.ts`.
