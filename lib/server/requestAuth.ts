import {
  FirebaseIdentityError,
  readFirebaseIdToken,
  verifyFirebaseIdToken,
  type FirebaseIdentity,
} from './firebaseIdentity';
import {
  BookAccessError,
  loadBookProjectState,
} from './firestoreBookReader';
import type { ProjectState } from '../editorial';

export interface AuthenticatedRequestContext {
  idToken: string;
  identity: FirebaseIdentity;
}

export interface AuthenticatedBookContext extends AuthenticatedRequestContext {
  bookId: string;
  state: ProjectState;
}

export async function authenticateFirebaseRequest(
  request: Request
): Promise<AuthenticatedRequestContext> {
  const idToken = readFirebaseIdToken(request.headers);
  if (!idToken) {
    throw new FirebaseIdentityError('Accedi al tuo account per continuare.', 401);
  }

  const identity = await verifyFirebaseIdToken(idToken);
  return { idToken, identity };
}

export async function authenticateBookRequest(
  request: Request,
  rawBookId: unknown
): Promise<AuthenticatedBookContext> {
  const { idToken, identity } = await authenticateFirebaseRequest(request);
  if (typeof rawBookId !== 'string' || !rawBookId.trim()) {
    throw new BookAccessError('Identificativo del libro mancante.', 400);
  }

  const bookId = rawBookId.trim();
  const state = await loadBookProjectState(bookId, idToken, identity);
  return { idToken, identity, bookId, state };
}

export function securityErrorResponse(error: unknown): Response | null {
  if (error instanceof FirebaseIdentityError || error instanceof BookAccessError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  return null;
}
