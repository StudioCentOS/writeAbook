import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFirebaseIdTokenClaims } from './firebaseIdentity';

function encodeJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function tokenWithClaims(claims: Record<string, unknown>): string {
  return (
    encodeJson({ alg: 'none', typ: 'JWT' }) +
    '.' +
    encodeJson(claims) +
    '.signature-placeholder'
  );
}

const projectId = 'writeabook-test-project';
const now = 1_800_000_000;

function validClaims(overrides: Record<string, unknown> = {}) {
  return {
    aud: projectId,
    iss: 'https://securetoken.google.com/' + projectId,
    sub: 'firebase-user-123',
    exp: now + 1800,
    iat: now - 60,
    auth_time: now - 3600,
    ...overrides,
  };
}

test('Firebase ID token claims accept the expected project and time envelope', () => {
  const claims = parseFirebaseIdTokenClaims(tokenWithClaims(validClaims()), projectId, now);
  assert.equal(claims.sub, 'firebase-user-123');
});

test('Firebase ID token claims reject a token minted for another project', () => {
  const token = tokenWithClaims(validClaims({ aud: 'another-project' }));
  assert.throws(() => parseFirebaseIdTokenClaims(token, projectId, now), /non valido/);
});

test('Firebase ID token claims reject expired tokens', () => {
  const token = tokenWithClaims(validClaims({ exp: now - 1 }));
  assert.throws(() => parseFirebaseIdTokenClaims(token, projectId, now), /scaduto/);
});

test('Firebase ID token claims reject missing subject and malformed JWTs', () => {
  const missingSubject = tokenWithClaims(validClaims({ sub: '' }));
  assert.throws(() => parseFirebaseIdTokenClaims(missingSubject, projectId, now), /non valido/);
  assert.throws(() => parseFirebaseIdTokenClaims('not-a-jwt', projectId, now), /Formato/);
});
