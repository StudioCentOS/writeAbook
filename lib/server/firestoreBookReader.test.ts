import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFirestoreFields, decodeFirestoreValue } from './firestoreBookReader';
import { mapComicPageDocument } from './firestoreBookReader';

test('Firestore REST decoder reads scalar fields without changing their types', () => {
  const decoded = decodeFirestoreFields({
    name: { stringValue: 'Capitolo 1' },
    order: { integerValue: '2' },
    approved: { booleanValue: true },
    updatedAt: { timestampValue: '2026-12-01T10:00:00.000Z' },
    nullable: { nullValue: null },
  });

  assert.deepEqual(decoded, {
    name: 'Capitolo 1',
    order: 2,
    approved: true,
    updatedAt: '2026-12-01T10:00:00.000Z',
    nullable: null,
  });
});

test('Firestore REST decoder recursively reads arrays and nested maps', () => {
  const decoded = decodeFirestoreValue({
    mapValue: {
      fields: {
        completedPhases: {
          arrayValue: {
            values: [{ integerValue: '1' }, { integerValue: '3' }],
          },
        },
        metadata: {
          mapValue: {
            fields: {
              label: { stringValue: 'Memoria' },
            },
          },
        },
      },
    },
  });

  assert.deepEqual(decoded, {
    completedPhases: [1, 3],
    metadata: { label: 'Memoria' },
  });
});

test('Firestore REST decoder treats absent array values as empty arrays', () => {
  assert.deepEqual(
    decodeFirestoreValue({ arrayValue: {} }),
    []
  );
});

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
