import firebaseConfig from '@/firebase-applet-config.json';
import {
  ApiSecurityError,
  isBookMember,
  normalizeBookId,
  parseBearerToken,
  type FirebaseIdentity,
} from './accessPolicy';
import {
  createInitialProjectState,
  migrateProjectState,
  type BookChapter,
  type ChatMessage,
  type IdeaNote,
  type ProjectState,
} from './editorial';

interface IdentityToolkitResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
  error?: {
    message?: string;
  };
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null | string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

interface FirestoreListResponse {
  documents?: FirestoreDocument[];
  nextPageToken?: string;
}

export interface AuthenticatedFirebaseUser extends FirebaseIdentity {
  idToken: string;
}

const FIRESTORE_API_BASE = 'https://firestore.googleapis.com/v1';

function getFirebaseApiKey(): string {
  const apiKey = process.env.FIREBASE_API_KEY || firebaseConfig.apiKey;
  if (!apiKey) {
    throw new ApiSecurityError(503, 'Configurazione Firebase non disponibile.');
  }
  return apiKey;
}

function getFirestoreBaseUrl(): string {
  const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  const databaseId =
    process.env.FIRESTORE_DATABASE_ID ||
    firebaseConfig.firestoreDatabaseId ||
    '(default)';

  return `${FIRESTORE_API_BASE}/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;
}

export async function requireFirebaseUser(
  request: Request
): Promise<AuthenticatedFirebaseUser> {
  const idToken = parseBearerToken(request.headers.get('authorization'));
  if (!idToken) {
    throw new ApiSecurityError(401, 'Accedi al tuo account per continuare.');
  }

  let response: Response;
  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        getFirebaseApiKey()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );
  } catch {
    throw new ApiSecurityError(
      503,
      'Il servizio di autenticazione non è raggiungibile. Riprova tra poco.'
    );
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new ApiSecurityError(
        503,
        'Il servizio di autenticazione non è disponibile. Riprova tra poco.'
      );
    }
    throw new ApiSecurityError(401, 'La sessione è scaduta. Accedi di nuovo.');
  }

  const payload = (await response.json()) as IdentityToolkitResponse;
  const user = payload.users?.[0];
  if (!user?.localId) {
    throw new ApiSecurityError(401, 'La sessione non è valida. Accedi di nuovo.');
  }

  return {
    uid: user.localId,
    email: user.email ?? null,
    emailVerified: user.emailVerified === true,
    idToken,
  };
}

function decodeFirestoreValue(value: FirestoreValue): unknown {
  if ('stringValue' in value) return value.stringValue ?? '';
  if ('integerValue' in value) return Number(value.integerValue ?? 0);
  if ('doubleValue' in value) return value.doubleValue ?? 0;
  if ('booleanValue' in value) return value.booleanValue ?? false;
  if ('timestampValue' in value) return value.timestampValue ?? '';
  if ('nullValue' in value) return null;

  if (value.arrayValue) {
    return (value.arrayValue.values ?? []).map(decodeFirestoreValue);
  }

  if (value.mapValue) {
    return decodeFirestoreFields(value.mapValue.fields ?? {});
  }

  return null;
}

function decodeFirestoreFields(
  fields: Record<string, FirestoreValue>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeFirestoreValue(value)])
  );
}

function documentFields(document: FirestoreDocument): Record<string, unknown> {
  return decodeFirestoreFields(document.fields ?? {});
}

async function firestoreRequest<T>(
  path: string,
  idToken: string
): Promise<T | null> {
  let response: Response;
  try {
    response = await fetch(`${getFirestoreBaseUrl()}/${path}`, {
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new ApiSecurityError(
      503,
      'Il servizio dei libri non è raggiungibile. Riprova tra poco.'
    );
  }

  if (response.status === 404) return null;
  if (response.status === 401) {
    throw new ApiSecurityError(401, 'La sessione è scaduta. Accedi di nuovo.');
  }
  if (response.status === 403) {
    throw new ApiSecurityError(403, 'Non hai accesso a questo libro.');
  }
  if (!response.ok) {
    throw new ApiSecurityError(
      response.status >= 500 ? 503 : 502,
      'Non è stato possibile leggere i dati del libro in modo sicuro.'
    );
  }

  return (await response.json()) as T;
}

async function listBookDocuments(
  bookId: string,
  collectionName: 'chapters' | 'sources' | 'messages',
  idToken: string,
  orderBy: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const pageSize = 1000;
  const maxPages = 5;
  const output: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken: string | undefined;

  for (let page = 0; page < maxPages; page += 1) {
    const query = new URLSearchParams({
      pageSize: String(pageSize),
      orderBy,
    });
    if (pageToken) query.set('pageToken', pageToken);

    const result = await firestoreRequest<FirestoreListResponse>(
      `books/${encodeURIComponent(bookId)}/${collectionName}?${query.toString()}`,
      idToken
    );

    for (const document of result?.documents ?? []) {
      const id = document.name?.split('/').pop() ?? '';
      if (id) output.push({ id, data: documentFields(document) });
    }

    pageToken = result?.nextPageToken;
    if (!pageToken) return output;
  }

  if (pageToken) {
    throw new ApiSecurityError(
      413,
      'Il libro contiene più di 5.000 elementi in una singola sezione. Dividi la raccolta prima di continuare.'
    );
  }

  return output;
}

function toIso(value: unknown, fallback = new Date().toISOString()): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  return fallback;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function mapBookState(
  bookId: string,
  raw: Record<string, unknown>,
  chaptersRaw: Array<{ id: string; data: Record<string, unknown> }>,
  sourcesRaw: Array<{ id: string; data: Record<string, unknown> }>,
  messagesRaw: Array<{ id: string; data: Record<string, unknown> }>
): ProjectState {
  const base = createInitialProjectState({
    id: bookId,
    authorName: asString(raw.authorName),
    bookWorkingTitle: asString(raw.bookWorkingTitle) || 'Nuovo Libro',
  });

  const chapters: BookChapter[] = chaptersRaw.map(({ id, data }) => ({
    id,
    order: Number(data.order) || 1,
    title: asString(data.title) || 'Capitolo',
    summary: asString(data.summary),
    content: asString(data.content),
    status: (asString(data.status) || 'proposta') as BookChapter['status'],
    missingDetails: asStringArray(data.missingDetails),
    approvedAt: typeof data.approvedAt === 'string' ? data.approvedAt : undefined,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  }));

  const ideas: IdeaNote[] = sourcesRaw.map(({ id, data }) => ({
    id,
    title: asString(data.title) || 'Appunto',
    content: asString(data.content),
    category: (asString(data.category) || 'ricordo') as IdeaNote['category'],
    factType: (asString(data.factType) || 'ricordo_personale') as IdeaNote['factType'],
    createdAt: toIso(data.createdAt),
  }));

  const messages: ChatMessage[] = messagesRaw.map(({ id, data }) => ({
    id,
    role: (asString(data.role) || 'assistant') as ChatMessage['role'],
    content: asString(data.content),
    phaseId: (Number(data.phaseId) || 1) as ChatMessage['phaseId'],
    isPhaseSummary: data.isPhaseSummary === true,
    createdAt: toIso(data.createdAt),
  }));

  return migrateProjectState({
    ...base,
    id: bookId,
    currentPhase: Number(raw.currentPhase) || 1,
    completedPhases: Array.isArray(raw.completedPhases)
      ? raw.completedPhases
          .filter(
            (value): value is number =>
              typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7
          )
          .map((value) => value as ProjectState['completedPhases'][number])
      : [],
    chapters,
    ideas,
    messages: messages.length > 0 ? messages : base.messages,
    registry: {
      ...base.registry,
      authorName: asString(raw.authorName),
      bookWorkingTitle: asString(raw.bookWorkingTitle),
      bookSubtitle: asString(raw.bookSubtitle),
      seriesName: asString(raw.seriesName),
      volumeNumber: Number(raw.volumeNumber) || 1,
      projectFormat: raw.projectFormat as ProjectState['registry']['projectFormat'],
      coverTheme: raw.coverTheme as ProjectState['registry']['coverTheme'],
      coverMotif: raw.coverMotif as ProjectState['registry']['coverMotif'],
      coverTagline: asString(raw.coverTagline),
      collaboratorEmails: asStringArray(raw.collaboratorEmails),
      bookConcept: asString(raw.bookConcept),
      bookMeaning: asString(raw.bookMeaning),
      writingGoals: asString(raw.writingGoals),
      dailyWritingFrequency: asString(raw.dailyWritingFrequency),
      informationTypes: asString(raw.informationTypes),
      genreAndTone: asString(raw.genreAndTone),
      targetReaders: asString(raw.targetReaders),
      bookPromise: asString(raw.bookPromise),
      styleGuidelines: asString(raw.styleGuidelines),
      plannedChapterCount: Number(raw.plannedChapterCount) || 6,
      plannedStructure: asString(raw.plannedStructure),
      onboardingCompleted: raw.onboardingCompleted === true,
      boundariesAndExclusions: asString(raw.boundariesAndExclusions),
      materialsAndRights: asString(raw.materialsAndRights),
      publishingPreferences: asString(raw.publishingPreferences),
      collaborationRules: asString(raw.collaborationRules),
      confirmedFacts: asStringArray(raw.confirmedFacts),
      itemsToVerify: asStringArray(raw.itemsToVerify),
      openQuestions: asStringArray(raw.openQuestions),
      nextAction: asString(raw.nextAction),
    },
    lastUpdatedAt: toIso(raw.updatedAt, base.lastUpdatedAt),
  });
}

export async function loadBookProjectState(
  identity: AuthenticatedFirebaseUser,
  rawBookId: unknown
): Promise<ProjectState> {
  const bookId = normalizeBookId(rawBookId);
  if (!bookId) {
    throw new ApiSecurityError(400, 'Identificativo del libro non valido.');
  }

  const document = await firestoreRequest<FirestoreDocument>(
    `books/${encodeURIComponent(bookId)}`,
    identity.idToken
  );
  if (!document) {
    throw new ApiSecurityError(404, 'Libro non trovato.');
  }

  const raw = documentFields(document);
  if (
    !isBookMember(
      { uid: identity.uid, email: identity.email, emailVerified: identity.emailVerified },
      raw
    )
  ) {
    throw new ApiSecurityError(403, 'Non hai accesso a questo libro.');
  }

  const [chapters, sources, messages] = await Promise.all([
    listBookDocuments(bookId, 'chapters', identity.idToken, 'order'),
    listBookDocuments(bookId, 'sources', identity.idToken, 'createdAt desc'),
    listBookDocuments(bookId, 'messages', identity.idToken, 'createdAt'),
  ]);

  return mapBookState(bookId, raw, chapters, sources, messages);
}

export function getFirebaseProjectId(): string {
  return process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
}


export interface BookRequestReference {
  bookId?: unknown;
}

export async function requireBookProject(
  request: Request,
  reference: BookRequestReference
): Promise<{ identity: AuthenticatedFirebaseUser; state: ProjectState }> {
  const identity = await requireFirebaseUser(request);
  const bookId = reference.bookId;
  const state = await loadBookProjectState(identity, bookId);
  return { identity, state };
}
