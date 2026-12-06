import test from "node:test";
import assert from "node:assert/strict";
import { createInitialProjectState } from "../editorial";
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
