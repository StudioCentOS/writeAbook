import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFirestoreFields, decodeFirestoreValue } from './firestoreBookReader';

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
