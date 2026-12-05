import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState } from './editorial';
import {
  addNewBookToLibrary,
  createBookLibraryState,
  createNextSagaVolumeInLibrary,
  deleteBookFromLibrary,
  getActiveBookFromLibrary,
  mergeCloudBooksIntoLibrary,
  migrateStoredLibrary,
  switchActiveBookInLibrary,
  upsertBookInLibrary,
} from './library';

test('multi-book library creates, switches, updates, and deletes books safely', () => {
  const first = createInitialProjectState({
    id: 'book-1',
    authorName: 'Lucia Conti',
    bookWorkingTitle: 'Primo Libro',
    onboardingCompleted: true,
  });
  let lib = createBookLibraryState(first);
  assert.equal(lib.books.length, 1);
  assert.equal(getActiveBookFromLibrary(lib).id, 'book-1');

  const added = addNewBookToLibrary(lib, {
    id: 'book-2',
    bookWorkingTitle: 'Secondo Libro',
  });
  lib = added.library;
  assert.equal(lib.books.length, 2);
  assert.equal(lib.activeBookId, 'book-2');
  assert.equal(added.createdBook.registry.authorName, 'Lucia Conti');
  assert.equal(added.createdBook.registry.onboardingCompleted, false);

  lib = switchActiveBookInLibrary(lib, 'book-1');
  assert.equal(getActiveBookFromLibrary(lib).registry.bookWorkingTitle, 'Primo Libro');

  const updated = {
    ...first,
    registry: { ...first.registry, bookWorkingTitle: 'Primo Libro Rivisto' },
  };
  lib = upsertBookInLibrary(lib, updated);
  assert.equal(getActiveBookFromLibrary(lib).registry.bookWorkingTitle, 'Primo Libro Rivisto');

  lib = deleteBookFromLibrary(lib, 'book-1');
  assert.equal(lib.books.length, 1);
  assert.equal(lib.activeBookId, 'book-2');

  // Deleting last book creates a clean fresh project automatically
  lib = deleteBookFromLibrary(lib, 'book-2');
  assert.equal(lib.books.length, 1);
  assert.notEqual(lib.activeBookId, 'book-2');
});

test('createNextSagaVolumeInLibrary clones style, cadence, author, and increments volume number', () => {
  const vol1 = createInitialProjectState({
    id: 'saga-1',
    authorName: 'Davide Serra',
    bookWorkingTitle: 'L’Impero di Vetro',
    onboardingCompleted: true,
  });
  vol1.registry.projectFormat = 'saga';
  vol1.registry.seriesName = 'L’Impero di Vetro';
  vol1.registry.styleGuidelines = 'Ritmato ed epico';
  vol1.registry.dailyWritingFrequency = '2 volte al giorno (mattina e sera)';
  vol1.registry.coverTheme = 'bordeaux';

  const lib = createBookLibraryState(vol1);
  const { library: nextLib, createdVolume } = createNextSagaVolumeInLibrary(lib, 'saga-1');

  assert.equal(nextLib.books.length, 2);
  assert.equal(nextLib.activeBookId, createdVolume.id);
  assert.equal(createdVolume.registry.projectFormat, 'saga');
  assert.equal(createdVolume.registry.volumeNumber, 2);
  assert.equal(createdVolume.registry.seriesName, 'L’Impero di Vetro');
  assert.equal(createdVolume.registry.styleGuidelines, 'Ritmato ed epico');
  assert.equal(createdVolume.registry.coverTheme, 'bordeaux');
});

test('migrateStoredLibrary and mergeCloudBooksIntoLibrary preserve legacy data cleanly', () => {
  const legacyMigrated = migrateStoredLibrary({
    legacySingleState: {
      currentPhase: 2,
      registry: {
        bookWorkingTitle: 'Vecchio Progetto',
      } as never,
    },
    legacyMotif: 'onde',
  });

  assert.equal(legacyMigrated.books.length, 1);
  assert.equal(legacyMigrated.books[0].registry.bookWorkingTitle, 'Vecchio Progetto');
  assert.equal(legacyMigrated.books[0].registry.coverMotif, 'onde');

  const cloudBook = createInitialProjectState({
    id: 'cloud-9',
    bookWorkingTitle: 'Dal Cloud',
    onboardingCompleted: true,
  });
  const merged = mergeCloudBooksIntoLibrary(legacyMigrated, [cloudBook], 'cloud-9');
  assert.equal(merged.books.length, 2);
  assert.equal(merged.activeBookId, 'cloud-9');
});
