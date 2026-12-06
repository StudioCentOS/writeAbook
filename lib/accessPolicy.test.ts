import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBookMember,
  normalizeBookId,
  parseBearerToken,
} from './accessPolicy';

test('parseBearerToken accepts a single case-insensitive bearer token', () => {
  assert.equal(parseBearerToken('Bearer abc.def'), 'abc.def');
  assert.equal(parseBearerToken('bearer abc.def'), 'abc.def');
  assert.equal(parseBearerToken('Basic abc.def'), null);
  assert.equal(parseBearerToken('Bearer abc def'), null);
  assert.equal(parseBearerToken(null), null);
});

test('normalizeBookId only accepts bounded Firestore document IDs', () => {
  assert.equal(normalizeBookId('book_123-abc'), 'book_123-abc');
  assert.equal(normalizeBookId(''), null);
  assert.equal(normalizeBookId('bad/id'), null);
  assert.equal(normalizeBookId('bad id'), null);
  assert.equal(normalizeBookId('x'.repeat(129)), null);
});

test('book access accepts the owner and only verified email collaborators', () => {
  const book = { ownerId: 'owner-1', collaboratorEmails: ['editor@example.com'] };

  assert.equal(
    isBookMember({ uid: 'owner-1', emailVerified: false }, book),
    true
  );
  assert.equal(
    isBookMember(
      { uid: 'editor-1', email: 'EDITOR@example.com', emailVerified: true },
      book
    ),
    true
  );
  assert.equal(
    isBookMember(
      { uid: 'editor-1', email: 'editor@example.com', emailVerified: false },
      book
    ),
    false
  );
  assert.equal(
    isBookMember(
      { uid: 'stranger', email: 'stranger@example.com', emailVerified: true },
      book
    ),
    false
  );
});
