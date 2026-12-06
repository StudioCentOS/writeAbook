import {
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ProjectState,
} from "../editorial";
import { getEditorialSkill, listEditorialSkills } from "./editorialSkills";

export interface BookMcpResource {
  uri: string;
  name: string;
  description: string;
  mimeType: "text/markdown";
}

export function buildBookResources(state: ProjectState): BookMcpResource[] {
  const bookId = encodeURIComponent(state.id);
  return [
    {
      uri: "writeabook://books/" + bookId + "/README.md",
      name: "Scheda del libro",
      description: "Metadati editoriali e stato del progetto.",
      mimeType: "text/markdown",
    },
    {
      uri: "writeabook://books/" + bookId + "/capitoli/index.md",
      name: "Indice dei capitoli",
      description: "Elenco ordinato dei capitoli e del loro stato.",
      mimeType: "text/markdown",
    },
    {
      uri: "writeabook://books/" + bookId + "/ricordi/index.md",
      name: "Indice dei ricordi",
      description: "Indice delle fonti e dei ricordi con provenienza.",
      mimeType: "text/markdown",
    },
    ...state.chapters.map((chapter) => ({
      uri: "writeabook://books/" + bookId + "/capitoli/" + encodeURIComponent(chapter.id) + ".md",
      name: "Capitolo " + chapter.order + ": " + chapter.title,
      description: "Capitolo in stato " + chapter.status + "; lettura soltanto.",
      mimeType: "text/markdown" as const,
    })),
    ...state.ideas.map((idea) => ({
      uri: "writeabook://books/" + bookId + "/ricordi/" + encodeURIComponent(idea.id) + ".md",
      name: idea.title,
      description: "Fonte " + idea.category + ", classificazione " + idea.factType + "; lettura soltanto.",
      mimeType: "text/markdown" as const,
    })),
    ...listEditorialSkills().map((skill) => ({
      uri: "writeabook://skills/" + encodeURIComponent(skill.id) + ".md",
      name: "Skill: " + skill.title,
      description: "Istruzioni operative editoriali.",
      mimeType: "text/markdown" as const,
    })),
  ];
}

export function readBookResource(state: ProjectState, uri: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return null;
  }

  if (parsed.protocol !== "writeabook:") return null;

  if (parsed.hostname === "skills") {
    let skillId: string;
    try {
      skillId = decodeURIComponent(parsed.pathname.slice(1).replace(/\.md$/, ""));
    } catch {
      return null;
    }
    const skill = getEditorialSkill(skillId);
    if (!skill) return null;
    return [
      "# " + skill.title,
      "",
      "ID: " + skill.id,
      "",
      skill.summary,
      "",
      skill.instructions,
    ].join("\n");
  }

  if (parsed.hostname !== "books") return null;

  let segments: string[];
  try {
    segments = parsed.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }

  const [bookId, kind, itemId] = segments;
  if (bookId !== state.id) return null;

  if (kind === "README.md" && segments.length === 2) {
    return [
      "# " + getDisplayBookTitle(state.registry.bookWorkingTitle),
      "",
      "**Autore:** " + getDisplayAuthorName(state.registry.authorName),
      "**Fase corrente:** " + state.currentPhase + "/7",
      "**Capitoli:** " + state.chapters.length,
      "**Ricordi e fonti:** " + state.ideas.length,
      "",
      state.registry.bookMeaning || state.registry.bookConcept || "Concept editoriale non ancora definito.",
      "",
      "Firestore è la fonte canonica. Questa risorsa è una proiezione di sola lettura.",
    ].join("\n");
  }

  if (kind === "capitoli" && itemId === "index.md" && segments.length === 3) {
    return [
      "# Capitoli di " + getDisplayBookTitle(state.registry.bookWorkingTitle),
      "",
      ...[...state.chapters]
        .sort((a, b) => a.order - b.order)
        .map((chapter) =>
          "- [" + String(chapter.order).padStart(2, "0") + ". " + chapter.title + "](" +
          encodeURIComponent(chapter.id) + ".md), stato: " + chapter.status + ", parole: " +
          (chapter.content.trim() ? chapter.content.trim().split(/\s+/).length : 0)
        ),
    ].join("\n");
  }

  if (kind === "ricordi" && itemId === "index.md" && segments.length === 3) {
    return [
      "# Ricordi e fonti di " + getDisplayBookTitle(state.registry.bookWorkingTitle),
      "",
      ...state.ideas.map((idea) =>
        "- [" + idea.title + "](" + encodeURIComponent(idea.id) + ".md), categoria: " +
        idea.category + ", provenienza: " + idea.factType
      ),
    ].join("\n");
  }

  if (kind === "capitoli" && itemId && itemId.endsWith(".md") && segments.length === 3) {
    const chapterId = itemId.slice(0, -3);
    const chapter = state.chapters.find((entry) => entry.id === chapterId);
    if (!chapter) return null;

    return [
      "# Capitolo " + chapter.order + ": " + chapter.title,
      "",
      "Stato: " + chapter.status,
      chapter.summary ? "> " + chapter.summary : "",
      "",
      chapter.content || "_Capitolo ancora vuoto._",
      chapter.missingDetails.length
        ? "## Da chiarire\n" + chapter.missingDetails.map((detail) => "- " + detail).join("\n")
        : "",
    ].join("\n");
  }

  if (kind === "ricordi" && itemId && itemId.endsWith(".md") && segments.length === 3) {
    const sourceId = itemId.slice(0, -3);
    const source = state.ideas.find((entry) => entry.id === sourceId);
    if (!source) return null;

    return [
      "# " + source.title,
      "",
      "Categoria: " + source.category,
      "Classificazione: " + source.factType,
      "Registrato: " + source.createdAt,
      "",
      source.content,
    ].join("\n");
  }

  return null;
}
