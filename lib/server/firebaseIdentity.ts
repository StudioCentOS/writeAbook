import firebaseConfig from '../../firebase-applet-config.json';

export interface FirebaseIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export class FirebaseIdentityError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = 'FirebaseIdentityError';
    this.status = status;
  }
}

interface FirebaseIdTokenClaims {
  aud?: unknown;
  iss?: unknown;
  sub?: unknown;
  exp?: unknown;
  iat?: unknown;
  auth_time?: unknown;
}

interface FirebaseLookupUser {
  localId?: unknown;
  email?: unknown;
  emailVerified?: unknown;
  validSince?: unknown;
  disabled?: unknown;
}

function decodeBase64UrlJson(segment: string): unknown {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as unknown;
}

/**
 * Parses the claims from a Firebase ID token and checks its project/time envelope.
 * Signature and account status are verified separately by the Firebase accounts:lookup API.
 */
export function parseFirebaseIdTokenClaims(
  idToken: string,
  projectId: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): FirebaseIdTokenClaims {
  if (!idToken || idToken.length > 16_384) {
    throw new FirebaseIdentityError('Token Firebase mancante o non valido.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new FirebaseIdentityError('Formato del token Firebase non valido.');
  }

  let claims: FirebaseIdTokenClaims;
  try {
    const decoded = decodeBase64UrlJson(parts[1]);
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      throw new Error('Invalid JWT payload');
    }
    claims = decoded as FirebaseIdTokenClaims;
  } catch {
    throw new FirebaseIdentityError('Contenuto del token Firebase non valido.');
  }

  const uid = typeof claims.sub === 'string' ? claims.sub : '';
  const expiration = Number(claims.exp);
  const issuedAt = Number(claims.iat);
  const authTime = Number(claims.auth_time);

  if (
    claims.aud !== projectId ||
    claims.iss !== 'https://securetoken.google.com/' + projectId ||
    !uid ||
    uid.length > 128 ||
    !Number.isInteger(expiration) ||
    expiration <= nowSeconds ||
    !Number.isInteger(issuedAt) ||
    issuedAt > nowSeconds + 60 ||
    !Number.isInteger(authTime) ||
    authTime > nowSeconds + 60
  ) {
    throw new FirebaseIdentityError('Token Firebase scaduto o non valido per questo progetto.');
  }

  return claims;
}

export function readFirebaseIdToken(
  headers: Headers,
  headerName = 'x-firebase-id-token'
): string | null {
  const value = headers.get(headerName)?.trim();
  if (!value) return null;
  const match = value.match(/^Bearer\s+(.+)$/i);
  return (match?.[1] ?? value).trim() || null;
}

/**
 * Verifies the Firebase ID token against Firebase Authentication itself.
 * The accounts:lookup endpoint validates the token and returns disabled/validSince
 * so revoked sessions can be rejected without a service-account credential.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseIdentity> {
  const projectId = String(firebaseConfig.projectId || '').trim();
  const apiKey = String(firebaseConfig.apiKey || '').trim();
  if (!projectId || !apiKey) {
    throw new FirebaseIdentityError('Configurazione Firebase incompleta sul server.', 503);
  }

  const claims = parseFirebaseIdTokenClaims(idToken, projectId);
  let response: Response;
  try {
    response = await fetch(
      'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' +
        encodeURIComponent(apiKey),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      }
    );
  } catch {
    throw new FirebaseIdentityError(
      'Il servizio di autenticazione Firebase non è raggiungibile.',
      503
    );
  }

  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new FirebaseIdentityError('Sessione Firebase non valida o scaduta.');
    }
    throw new FirebaseIdentityError('Verifica della sessione Firebase temporaneamente non disponibile.', 503);
  }

  let payload: { users?: FirebaseLookupUser[] };
  try {
    payload = (await response.json()) as { users?: FirebaseLookupUser[] };
  } catch {
    throw new FirebaseIdentityError('Risposta di autenticazione Firebase non valida.', 503);
  }

  const users = Array.isArray(payload.users) ? payload.users : [];
  const user = users.length === 1 ? users[0] : null;
  if (!user || user.localId !== claims.sub || user.disabled === true) {
    throw new FirebaseIdentityError('Account Firebase non valido o disabilitato.');
  }

  const validSince = Number(user.validSince || 0);
  const authTime = Number(claims.auth_time);
  if (Number.isFinite(validSince) && validSince > 0 && authTime < validSince) {
    throw new FirebaseIdentityError('Sessione Firebase revocata. Accedi di nuovo.');
  }

  return {
    uid: String(user.localId),
    email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : null,
    emailVerified: user.emailVerified === true || user.emailVerified === 'true',
  };
}
