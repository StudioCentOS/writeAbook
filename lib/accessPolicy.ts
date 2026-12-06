export interface FirebaseIdentity {
  uid: string;
  email?: string | null;
  emailVerified: boolean;
}

export interface BookAccessRecord {
  ownerId?: unknown;
  collaboratorEmails?: unknown;
}

export class ApiSecurityError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiSecurityError';
    this.status = status;
  }
}

export function parseBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

export function normalizeBookId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  return candidate.length >= 1 &&
    candidate.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(candidate)
    ? candidate
    : null;
}

export function isBookMember(
  identity: FirebaseIdentity,
  book: BookAccessRecord
): boolean {
  if (typeof book.ownerId === 'string' && book.ownerId === identity.uid) {
    return true;
  }

  if (!identity.emailVerified || !identity.email) return false;
  if (!Array.isArray(book.collaboratorEmails)) return false;

  const normalizedEmail = identity.email.trim().toLowerCase();
  if (!normalizedEmail) return false;

  return book.collaboratorEmails.some(
    (entry) =>
      typeof entry === 'string' && entry.trim().toLowerCase() === normalizedEmail
  );
}

export function getSecurityFailure(
  error: unknown
): { status: number; message: string } | null {
  return error instanceof ApiSecurityError
    ? { status: error.status, message: error.message }
    : null;
}
