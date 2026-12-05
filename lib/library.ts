import {
  createInitialProjectState,
  generateBookId,
  migrateProjectState,
  type CoverMotif,
  type ProjectState,
} from './editorial';
import { type LinkedGoogleDriveInfo } from './googleDrive';

export interface LinkedNotebookLmSummary {
  notebookName: string;
  displayName: string;
  notebookUrl: string;
  lastSyncedAt: string;
  totalSourcesCount: number;
}

export interface BookWorkspaceLinks {
  coverMotif?: CoverMotif;
  drive?: LinkedGoogleDriveInfo;
  notebook?: LinkedNotebookLmSummary;
}

export interface BookLibraryState {
  activeBookId: string;
  books: ProjectState[];
  linksByBookId: Record<string, BookWorkspaceLinks>;
}

export const MULTI_BOOK_STORAGE_KEY = 'laboratorio_editoriale_library_v2';
export const LEGACY_SINGLE_BOOK_STORAGE_KEY = 'enrico_caputo_laboratorio_editoriale_v1';
export const LEGACY_MOTIF_STORAGE_KEY = 'enrico_caputo_cover_motif_v1';
export const LEGACY_NOTEBOOKLM_LINK_KEY = 'enrico_caputo_notebooklm_link_v1';
export const LEGACY_GDRIVE_LINK_KEY = 'enrico_caputo_gdrive_link_v1';

export function createBookLibraryState(initialBook?: ProjectState): BookLibraryState {
  const first = initialBook ? migrateProjectState(initialBook) : createInitialProjectState();
  return {
    activeBookId: first.id,
    books: [first],
    linksByBookId: {},
  };
}

export function getActiveBookFromLibrary(library: BookLibraryState): ProjectState {
  return (
    library.books.find((b) => b.id === library.activeBookId) ??
    library.books[0] ??
    createInitialProjectState()
  );
}

export function upsertBookInLibrary(
  library: BookLibraryState,
  book: ProjectState,
  setActive = true
): BookLibraryState {
  const normalized = migrateProjectState(book);
  const exists = library.books.some((b) => b.id === normalized.id);
  const books = exists
    ? library.books.map((b) => (b.id === normalized.id ? normalized : b))
    : [normalized, ...library.books];

  return {
    ...library,
    activeBookId: setActive ? normalized.id : library.activeBookId,
    books,
  };
}

export function switchActiveBookInLibrary(
  library: BookLibraryState,
  bookId: string
): BookLibraryState {
  if (!library.books.some((b) => b.id === bookId)) return library;
  return {
    ...library,
    activeBookId: bookId,
  };
}

export function addNewBookToLibrary(
  library: BookLibraryState,
  options?: {
    id?: string;
    authorName?: string;
    bookWorkingTitle?: string;
    onboardingCompleted?: boolean;
  }
): { library: BookLibraryState; createdBook: ProjectState } {
  const active = getActiveBookFromLibrary(library);
  const createdBook = createInitialProjectState({
    id: options?.id || generateBookId(),
    authorName: options?.authorName ?? active.registry.authorName,
    bookWorkingTitle: options?.bookWorkingTitle ?? 'Nuovo Libro',
    onboardingCompleted: options?.onboardingCompleted ?? false,
  });

  return {
    createdBook,
    library: {
      ...library,
      activeBookId: createdBook.id,
      books: [createdBook, ...library.books],
    },
  };
}

export function createNextSagaVolumeInLibrary(
  library: BookLibraryState,
  sourceBookId: string
): { library: BookLibraryState; createdVolume: ProjectState } {
  const source =
    library.books.find((b) => b.id === sourceBookId) ?? getActiveBookFromLibrary(library);
  const baseSeriesName =
    source.registry.seriesName.trim() || source.registry.bookWorkingTitle.trim() || 'Saga';
  const nextVolumeNumber = Math.max(2, (source.registry.volumeNumber || 1) + 1);
  const createdVolume = createInitialProjectState({
    id: generateBookId('vol'),
    authorName: source.registry.authorName,
    bookWorkingTitle: `${baseSeriesName} — Volume ${nextVolumeNumber}`,
    onboardingCompleted: false,
  });

  createdVolume.registry = {
    ...createdVolume.registry,
    seriesName: baseSeriesName,
    volumeNumber: nextVolumeNumber,
    projectFormat: 'saga',
    coverTheme: source.registry.coverTheme,
    coverMotif: source.registry.coverMotif,
    styleGuidelines: source.registry.styleGuidelines,
    dailyWritingFrequency: source.registry.dailyWritingFrequency,
    informationTypes: source.registry.informationTypes,
    writingGoals: source.registry.writingGoals,
    collaboratorEmails: [...source.registry.collaboratorEmails],
    collaborationRules: source.registry.collaborationRules,
  };

  return {
    createdVolume,
    library: {
      ...library,
      activeBookId: createdVolume.id,
      books: [createdVolume, ...library.books],
    },
  };
}

export function deleteBookFromLibrary(
  library: BookLibraryState,
  bookId: string
): BookLibraryState {
  const remaining = library.books.filter((b) => b.id !== bookId);
  const nextLinks = { ...library.linksByBookId };
  delete nextLinks[bookId];

  if (remaining.length === 0) {
    const fresh = createInitialProjectState();
    return {
      activeBookId: fresh.id,
      books: [fresh],
      linksByBookId: {},
    };
  }

  const nextActiveId =
    library.activeBookId === bookId ? remaining[0].id : library.activeBookId;

  return {
    activeBookId: nextActiveId,
    books: remaining,
    linksByBookId: nextLinks,
  };
}

export function setBookLinksInLibrary(
  library: BookLibraryState,
  bookId: string,
  patch: Partial<BookWorkspaceLinks>
): BookLibraryState {
  const prev = library.linksByBookId[bookId] ?? {};
  return {
    ...library,
    linksByBookId: {
      ...library.linksByBookId,
      [bookId]: {
        ...prev,
        ...patch,
      },
    },
  };
}

export function mergeCloudBooksIntoLibrary(
  library: BookLibraryState,
  cloudBooks: ProjectState[],
  preferredActiveId?: string
): BookLibraryState {
  if (cloudBooks.length === 0) return library;
  const byId = new Map<string, ProjectState>();

  for (const local of library.books) {
    byId.set(local.id, local);
  }
  for (const cloud of cloudBooks) {
    const existing = byId.get(cloud.id);
    if (!existing || cloud.lastUpdatedAt >= existing.lastUpdatedAt) {
      byId.set(cloud.id, cloud);
    }
  }

  const mergedBooks = Array.from(byId.values()).sort((a, b) =>
    b.lastUpdatedAt.localeCompare(a.lastUpdatedAt)
  );
  const nextActive =
    preferredActiveId && byId.has(preferredActiveId)
      ? preferredActiveId
      : byId.has(library.activeBookId)
        ? library.activeBookId
        : mergedBooks[0].id;

  return {
    ...library,
    activeBookId: nextActive,
    books: mergedBooks,
  };
}

export function migrateStoredLibrary(params: {
  rawLibrary?: Partial<BookLibraryState> | null;
  legacySingleState?: Partial<ProjectState> | null;
  legacyMotif?: CoverMotif | null;
  legacyDrive?: LinkedGoogleDriveInfo | null;
  legacyNotebook?: LinkedNotebookLmSummary | null;
}): BookLibraryState {
  if (
    params.rawLibrary &&
    Array.isArray(params.rawLibrary.books) &&
    params.rawLibrary.books.length > 0
  ) {
    const books = params.rawLibrary.books.map((b) => migrateProjectState(b));
    const activeBookId =
      typeof params.rawLibrary.activeBookId === 'string' &&
      books.some((b) => b.id === params.rawLibrary!.activeBookId)
        ? params.rawLibrary.activeBookId
        : books[0].id;

    return {
      activeBookId,
      books,
      linksByBookId:
        params.rawLibrary.linksByBookId && typeof params.rawLibrary.linksByBookId === 'object'
          ? params.rawLibrary.linksByBookId
          : {},
    };
  }

  if (params.legacySingleState) {
    const migrated = migrateProjectState(params.legacySingleState);
    if (params.legacyMotif) {
      migrated.registry.coverMotif = params.legacyMotif;
    }
    const links: BookWorkspaceLinks = {};
    if (params.legacyMotif) links.coverMotif = params.legacyMotif;
    if (params.legacyDrive?.folderId) links.drive = params.legacyDrive;
    if (params.legacyNotebook?.notebookName) links.notebook = params.legacyNotebook;

    return {
      activeBookId: migrated.id,
      books: [migrated],
      linksByBookId: Object.keys(links).length > 0 ? { [migrated.id]: links } : {},
    };
  }

  return createBookLibraryState();
}
