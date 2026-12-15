import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOGIN_EMAIL_DOMAIN,
  formatFirebaseAuthErrorItalian,
  formatFirestoreSyncErrorItalian,
  normalizeLoginEmail,
} from './authHelpers';

test('normalizeLoginEmail maps bare usernames to default domain and preserves full emails', () => {
  assert.equal(
    normalizeLoginEmail('UtenteEsempio'),
    `utenteesempio@${DEFAULT_LOGIN_EMAIL_DOMAIN}`
  );
  assert.equal(
    normalizeLoginEmail('  utenteesempio@laboratorioeditoriale.it  '),
    'utenteesempio@laboratorioeditoriale.it'
  );
  assert.equal(
    normalizeLoginEmail('Mario.Rossi@Gmail.com'),
    'mario.rossi@gmail.com'
  );
  assert.equal(normalizeLoginEmail('   '), '');
});

test('formatFirebaseAuthErrorItalian returns clear Italian guidance for common auth errors', () => {
  assert.match(
    formatFirebaseAuthErrorItalian({ code: 'auth/invalid-credential' }),
    /non corretti/i
  );
  assert.match(
    formatFirebaseAuthErrorItalian({ code: 'auth/weak-password' }),
    /6 caratteri/i
  );
  assert.match(
    formatFirebaseAuthErrorItalian({ code: 'auth/too-many-requests' }),
    /Troppi tentativi/i
  );
  assert.match(
    formatFirebaseAuthErrorItalian({ code: 'auth/unauthorized-domain' }),
    /Domini autorizzati/i
  );
  assert.match(
    formatFirebaseAuthErrorItalian({
      code: '',
      message: 'The current domain is not authorized for OAuth operations.',
    }),
    /Domini autorizzati/i
  );
});

test('formatFirestoreSyncErrorItalian converts raw JSON FirestoreErrorInfo into readable Italian', () => {
  const jsonErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'books/book_123',
    })
  );
  const formatted = formatFirestoreSyncErrorItalian(jsonErr);
  assert.match(formatted, /Salvataggio online/i);
  assert.doesNotMatch(formatted, /operationType/);
});
