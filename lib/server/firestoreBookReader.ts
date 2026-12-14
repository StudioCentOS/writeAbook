import firebaseConfig from '../../firebase-applet-config.json';
import {
  createInitialProjectState,
  migrateProjectState,
  type BookChapter,
  type IdeaNote,
  type InterviewPhaseId,
  type ProjectState,
} from '../editorial';
import {
  getWorkType,
  normalizeComicPages,
  normalizeComicSpec,
  type ComicPage,
} from '../comicModel';
import type { FirebaseIdentity } from './firebaseIdentity';

type FirestoreRestDocument = {
  name?: string;
  fields?: Record<string, unknown>;
};

type FirestoreListResponse = {
  documents?: FirestoreRestDocument[];
  nextPageToken?: string;
};

export class BookAccessError extends Error {
  readonly status: number;

  constructor(message: string, status = 404) {
    super(message);
    this.name = 'BookAccessError';
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function decodeFirestoreValue(value: unknown): unknown {
  if (!isRecord(value)) return undefined;

  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('referenceValue' in value) return value.referenceValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('geoPointValue' in value) return value.geoPointValue;

  if ('arrayValue' in value) {
    const arrayValue = isRecord(value.arrayValue) ? value.arrayValue : {};
    const values = Array.isArray(arrayValue.values) ? arrayValue.values : [];
    return values.map(decodeFirestoreValue);
  }

  if ('mapValue' in value) {
    const mapValue = isRecord(value.mapValue) ? value.mapValue : {};
    const fields = isRecord(mapValue.fields) ? mapValue.fields : {};
    return decodeFirestoreFields(fields);
  }

  return undefined;
}

export function decodeFirestoreFields(fields: Record<string, unknown>): Record<string, unknown> {
  const decoded: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    decoded[key] = decodeFirestoreValue(value);
  }
  return decoded;
}

function getDocumentId(document: FirestoreRestDocument): string {
  const name = typeof document.name === 'string' ? document.name : '';
  return name.split('/').filter(Boolean).at(-1) || '';
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function asInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : fallback;
}

function asIntegerArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.map(Number).filter((item) => Number.isInteger(item))
    : [];
}

function asIsoDate(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : fallback;
}

function enumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && allowed.includes(value as T)
    ? (value as T)
    : fallback;
}

function documentFields(document: FirestoreRestDocument): Record<string, unknown> {
  return decodeFirestoreFields(isRecord(document.fields) ? document.fields : {});
}

function firestoreBaseUrl(): string {
  const projectId = String(firebaseConfig.projectId || '').trim();
  const databaseId = String(firebaseConfig.firestoreDatabaseId || '(default)').trim();
  if (!projectId || !databaseId) {
    throw new BookAccessError('Configurazione Firestore incompleta.', 503);
  }
  return (
    'https://firestore.googleapis.com/v1/projects/' +
    encodeURIComponent(projectId) +
    '/databases/' +
    encodeURIComponent(databaseId) +
    '/documents'
  );
}

async function firestoreGet(
  url: string,
  idToken: string
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + idToken,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BookAccessError('Firestore non è raggiungibile in questo momento.', 503);
  }

  if (response.status === 403 || response.status === 404) {
    throw new BookAccessError('Libro non trovato o accesso non autorizzato.', 404);
  }
  if (!response.ok) {
    throw new BookAccessError('Lettura Firestore non riuscita.', 502);
  }

  try {
    const payload = (await response.json()) as unknown;
    return isRecord(payload) ? payload : {};
  } catch {
    throw new BookAccessError('Risposta Firestore non valida.', 502);
  }
}

async function listCollection(
  parentPath: string,
  collectionName: string,
  idToken: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const result: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken: string | null = null;
  const maxPages = 10;

  for (let page = 0; page < maxPages; page += 1) {
    const url = new URL(parentPath + '/' + collectionName);
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const payload = (await firestoreGet(url.toString(), idToken)) as FirestoreListResponse;
    for (const document of payload.documents ?? []) {
      const id = getDocumentId(document);
      if (!id) continue;
      result.push({ id, data: documentFields(document) });
    }

    pageToken = typeof payload.nextPageToken === 'string' ? payload.nextPageToken : null;
    if (!pageToken) return result;
  }

  throw new BookAccessError(
    'Il libro contiene più di 1.000 elementi in una sottocollezione. Riduci lo storico prima di avviare l’agente.',
    413
  );
}

const CHAPTER_STATUSES = [
  'proposta',
  'revisione',
  'approvata',
  'da_completare',
] as const;
const IDEA_CATEGORIES = [
  'ricordo',
  'idea',
  'episodio',
  'persona',
  'materiale',
  'da_verificare',
] as const;
const IDEA_FACT_TYPES = [
  'fatto_reale',
  'ricordo_personale',
  'opinione',
  'ricostruzione',
  'da_verificare',
] as const;
const PROJECT_FORMATS = ['libro_singolo', 'saga', 'multi_capitolo'] as const;
const COVER_THEMES = ['lapis', 'avorio', 'bordeaux', 'bosco'] as const;
const COVER_MOTIFS = ['penna', 'onde', 'bussola', 'ulivo', 'casa', 'nessuno'] as const;

function mapChapter(id: string, raw: Record<string, unknown>, now: string): BookChapter {
  return {
    id,
    order: Math.max(1, Math.min(100, asInteger(raw.order, 1))),
    title: asString(raw.title, 'Capitolo'),
    summary: asString(raw.summary),
    content: asString(raw.content),
    status: enumValue(raw.status, CHAPTER_STATUSES, 'proposta'),
    missingDetails: asStringArray(raw.missingDetails),
    approvedAt: typeof raw.approvedAt === 'string' ? raw.approvedAt : undefined,
    createdAt: asIsoDate(raw.createdAt, now),
    updatedAt: asIsoDate(raw.updatedAt, now),
  };
}

export function mapComicPageDocument(
  id: string,
  raw: Record<string, unknown>,
  now: string
): ComicPage | null {
  const page = normalizeComicPages([{ ...raw, id }])[0];
  if (!page) return null;
  return {
    ...page,
    createdAt: asIsoDate(raw.createdAt, page.createdAt || now),
    updatedAt: asIsoDate(raw.updatedAt, page.updatedAt || now),
  };
}

function mapIdea(id: string, raw: Record<string, unknown>, now: string): IdeaNote {
  return {
    id,
    title: asString(raw.title, 'Appunto'),
    content: asString(raw.content),
    category: enumValue(raw.category, IDEA_CATEGORIES, 'ricordo'),
    factType: enumValue(raw.factType, IDEA_FACT_TYPES, 'ricordo_personale'),
    createdAt: asIsoDate(raw.createdAt, now),
  };
}

function mapMessage(
  id: string,
  raw: Record<string, unknown>,
  now: string
): ProjectState['messages'][number] | null {
  const role = raw.role === 'user' || raw.role === 'assistant' ? raw.role : null;
  const phase = asInteger(raw.phaseId, 1);
  if (!role || phase < 1 || phase > 7) return null;

  return {
    id,
    role,
    content: asString(raw.content),
    phaseId: phase as InterviewPhaseId,
    isPhaseSummary: raw.isPhaseSummary === true,
    createdAt: asIsoDate(raw.createdAt, now),
  };
}

export async function loadBookProjectState(
  bookIdInput: string,
  idToken: string,
  identity: FirebaseIdentity
): Promise<ProjectState> {
  const bookId = bookIdInput.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bookId)) {
    throw new BookAccessError('Identificativo del libro non valido.', 400);
  }

  const baseUrl = firestoreBaseUrl();
  const documentUrl = baseUrl + '/books/' + encodeURIComponent(bookId);
  const metadataDocument = await firestoreGet(documentUrl, idToken);
  const metadata = documentFields(metadataDocument as FirestoreRestDocument);

  const ownerId = asString(metadata.ownerId);
  const collaboratorEmails = asStringArray(metadata.collaboratorEmails).map((email) =>
    email.trim().toLowerCase()
  );
  const isOwner = ownerId === identity.uid;
  const isVerifiedCollaborator =
    identity.emailVerified &&
    Boolean(identity.email) &&
    collaboratorEmails.includes(identity.email || '');

  if (!isOwner && !isVerifiedCollaborator) {
    throw new BookAccessError('Libro non trovato o accesso non autorizzato.', 404);
  }

  const parentPath = baseUrl + '/books/' + encodeURIComponent(bookId);
  const [chapterDocs, sourceDocs, messageDocs, pageDocs] = await Promise.all([
    listCollection(parentPath, 'chapters', idToken),
    listCollection(parentPath, 'sources', idToken),
    listCollection(parentPath, 'messages', idToken),
    listCollection(parentPath, 'pages', idToken),
  ]);

  const now = new Date().toISOString();
  const base = createInitialProjectState({
    id: bookId,
    authorName: asString(metadata.authorName),
    bookWorkingTitle: asString(metadata.bookWorkingTitle, 'Nuovo Libro'),
    onboardingCompleted: metadata.onboardingCompleted === true,
  });

  const phase = asInteger(metadata.currentPhase, 1);
  const completedPhases = asIntegerArray(metadata.completedPhases).filter(
    (item): item is InterviewPhaseId => item >= 1 && item <= 7
  );

  const state: ProjectState = migrateProjectState({
    ...base,
    id: bookId,
    currentPhase: (phase >= 1 && phase <= 7 ? phase : 1) as InterviewPhaseId,
    completedPhases,
    chapters: chapterDocs
      .map((item) => mapChapter(item.id, item.data, now))
      .sort((a, b) => a.order - b.order),
    pages: pageDocs
      .map((item) => mapComicPageDocument(item.id, item.data, now))
      .filter((item): item is ComicPage => item !== null),
    ideas: sourceDocs.map((item) => mapIdea(item.id, item.data, now)),
    messages: messageDocs
      .map((item) => mapMessage(item.id, item.data, now))
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    drafts: [],
    registry: {
      ...base.registry,
      workType: getWorkType(metadata.workType),
      comicSpec: normalizeComicSpec(metadata.comicSpec),
      authorName: asString(metadata.authorName),
      bookWorkingTitle: asString(metadata.bookWorkingTitle, 'Nuovo Libro'),
      bookSubtitle: asString(metadata.bookSubtitle),
      seriesName: asString(metadata.seriesName),
      volumeNumber: Math.max(1, Math.min(99, asInteger(metadata.volumeNumber, 1))),
      projectFormat: enumValue(metadata.projectFormat, PROJECT_FORMATS, 'libro_singolo'),
      coverTheme: enumValue(metadata.coverTheme, COVER_THEMES, 'lapis'),
      coverMotif: enumValue(metadata.coverMotif, COVER_MOTIFS, 'penna'),
      coverTagline: asString(metadata.coverTagline),
      collaboratorEmails,
      bookConcept: asString(metadata.bookConcept),
      bookMeaning: asString(metadata.bookMeaning),
      writingGoals: asString(metadata.writingGoals),
      dailyWritingFrequency: asString(metadata.dailyWritingFrequency),
      informationTypes: asString(metadata.informationTypes),
      genreAndTone: asString(metadata.genreAndTone),
      targetReaders: asString(metadata.targetReaders),
      bookPromise: asString(metadata.bookPromise),
      styleGuidelines: asString(metadata.styleGuidelines),
      plannedChapterCount: Math.max(1, Math.min(100, asInteger(metadata.plannedChapterCount, 6))),
      plannedStructure: asString(metadata.plannedStructure),
      onboardingCompleted: metadata.onboardingCompleted === true,
      boundariesAndExclusions: asString(metadata.boundariesAndExclusions),
      materialsAndRights: asString(metadata.materialsAndRights),
      publishingPreferences: asString(metadata.publishingPreferences),
      collaborationRules: asString(metadata.collaborationRules),
      confirmedFacts: asStringArray(metadata.confirmedFacts),
      itemsToVerify: asStringArray(metadata.itemsToVerify),
      openQuestions: asStringArray(metadata.openQuestions),
      nextAction: asString(metadata.nextAction),
    },
    lastUpdatedAt: asIsoDate(metadata.updatedAt, now),
  });

  return state;
}
