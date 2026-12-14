import test from "node:test";
import assert from "node:assert/strict";
import { createInitialProjectState } from "../editorial";
import { createEmptyComicPage } from "../comicModel";
import { buildBookResources, readBookResource } from "./bookMcpResources";

test("resources list canonical book views and runtime editorial skills", () => {
  const state = createInitialProjectState({ id: "book_123", authorName: "Ada" });
  state.chapters.push({
    id: "chapter_1",
    order: 1,
    title: "L'inizio",
    summary: "Primo ricordo",
    content: "Il primo testo.",
    status: "approvata",
    missingDetails: [],
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  });

  const resources = buildBookResources(state);
  assert.ok(resources.some((item) => item.uri === "writeabook://books/book_123/README.md"));
  assert.ok(resources.some((item) => item.uri === "writeabook://books/book_123/capitoli/chapter_1.md"));
  assert.ok(resources.some((item) => item.uri === "writeabook://skills/source-provenance.md"));
  assert.ok(resources.every((item) => item.mimeType === "text/markdown"));
});

test("chapter resource returns canonical text and denies cross-book identifiers", () => {
  const state = createInitialProjectState({ id: "book_123" });
  state.chapters.push({
    id: "chapter_1",
    order: 1,
    title: "L'inizio",
    summary: "Primo ricordo",
    content: "Il primo testo.",
    status: "approvata",
    missingDetails: [],
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  });

  const resource = readBookResource(
    state,
    "writeabook://books/book_123/capitoli/chapter_1.md"
  );

  assert.match(resource ?? "", /Il primo testo/);
  assert.match(resource ?? "", /Stato: approvata/);
  assert.equal(
    readBookResource(
      state,
      "writeabook://books/other_book/capitoli/chapter_1.md"
    ),
    null
  );
});

test("skill resource exposes operational instructions without book content", () => {
  const state = createInitialProjectState({ id: "book_123" });
  const resource = readBookResource(
    state,
    "writeabook://skills/kdp-production-preflight.md"
  );

  assert.match(resource ?? "", /Preflight Amazon KDP/);
  assert.match(resource ?? "", /Non effettuare il click finale/);
  assert.equal(
    readBookResource(state, "https://example.com/private"),
    null
  );
});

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
