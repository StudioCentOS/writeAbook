'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithPopup,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type AuthError,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  INTERVIEW_PHASES,
  createInitialProjectState,
  migrateProjectState,
  type BookChapter,
  type ChatMessage,
  type CoverMotif,
  type CoverTheme,
  type IdeaNote,
  type InterviewPhaseId,
  type ProjectFormat,
  type ProjectState,
} from './editorial';
import {
  DEFAULT_LOGIN_EMAIL_DOMAIN,
  formatFirebaseAuthErrorItalian,
  formatFirestoreSyncErrorItalian,
  normalizeLoginEmail,
} from './authHelpers';
import {
  normalizeComicPages,
  normalizeComicSpec,
  type ComicPage,
  type ComicSpec,
  type WorkType,
} from './comicModel';

export {
  DEFAULT_LOGIN_EMAIL_DOMAIN,
  formatFirebaseAuthErrorItalian,
  formatFirestoreSyncErrorItalian,
  normalizeLoginEmail,
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const fallbackDbId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-laboratorioedito-d23b7383-5d01-4e5d-8f9a-fbe6bca19ed8';
export const db = getFirestore(app, fallbackDbId);
export const auth = getAuth(app);

/**
 * Calls first-party API routes with the current Firebase ID token.
 * Existing headers, including a separate Google OAuth Authorization token,
 * are preserved.
 */
export async function fetchWithFirebaseIdToken(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Accedi al tuo account per continuare.');
  }

  const idToken = await currentUser.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('X-Firebase-ID-Token', idToken);

  return fetch(input, {
    ...init,
    headers,
  });
}
export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/notebook',
  'https://www.googleapis.com/auth/drive.file',
] as const;
export const NOTEBOOK_OAUTH_SCOPES = GOOGLE_WORKSPACE_SCOPES;

export const googleProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({ prompt: 'select_account' });

let cachedGoogleAccessToken: string | null = null;

export function getGoogleWorkspaceAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export function clearGoogleWorkspaceAccessToken(): void {
  cachedGoogleAccessToken = null;
}

export function getNotebookAccessToken(): string | null {
  return getGoogleWorkspaceAccessToken();
}

export function clearNotebookAccessToken(): void {
  clearGoogleWorkspaceAccessToken();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (typeof window === 'undefined' || connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}


export async function signInWithEmailForSync(
  identifier: string,
  password: string
): Promise<User> {
  const email = normalizeLoginEmail(identifier);
  if (!email) {
    throw new Error('Inserisci il tuo nome utente o indirizzo email.');
  }
  if (!password) {
    throw new Error('Inserisci la password.');
  }
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function registerWithEmailForSync(
  identifier: string,
  password: string,
  displayName?: string
): Promise<User> {
  const email = normalizeLoginEmail(identifier);
  if (!email) {
    throw new Error('Inserisci un nome utente o un indirizzo email.');
  }
  if (password.length < 6) {
    throw new Error('La password deve contenere almeno 6 caratteri.');
  }
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const cleanName = displayName?.trim();
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName });
  }
  return credential.user;
}

export async function sendPasswordResetForSync(identifier: string): Promise<void> {
  const email = normalizeLoginEmail(identifier);
  if (!email) {
    throw new Error('Inserisci prima il tuo indirizzo email.');
  }
  await sendPasswordResetEmail(auth, email);
}

export async function signInWithGoogleForSync(): Promise<User | null> {
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(credential);
    cachedGoogleAccessToken = oauthCred?.accessToken ?? null;
    return credential.user;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';

    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }

    throw error;
  }
}

/**
 * Completes the Google OAuth redirect flow and restores its short-lived
 * access token in memory for Drive and Gemini Notebook calls.
 */
export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  const credential = await getRedirectResult(auth);
  if (!credential) return null;

  const oauthCred = GoogleAuthProvider.credentialFromResult(credential);
  cachedGoogleAccessToken = oauthCred?.accessToken ?? null;
  return credential.user;
}

export async function requestGoogleWorkspaceOAuthToken(): Promise<{
  user: User;
  accessToken: string;
}> {
  const currentUser = auth.currentUser;
  const hasGoogleLinked = Boolean(
    currentUser?.providerData.some((p) => p.providerId === 'google.com')
  );

  if (currentUser && !hasGoogleLinked) {
    try {
      const linked = await linkWithPopup(currentUser, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(linked);
      if (!oauthCred?.accessToken) {
        throw new Error(
          'Google non ha restituito i permessi per Google Drive e NotebookLM. Riprova spuntando gli accessi richiesti.'
        );
      }
      cachedGoogleAccessToken = oauthCred.accessToken;
      return { user: linked.user, accessToken: oauthCred.accessToken };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use' ||
        code === 'auth/provider-already-linked'
      ) {
        const errCred = GoogleAuthProvider.credentialFromError(err as AuthError);
        if (errCred?.accessToken) {
          cachedGoogleAccessToken = errCred.accessToken;
          return { user: currentUser, accessToken: errCred.accessToken };
        }
        throw new Error(
          'Questo account Google è già collegato a un altro profilo. Per usare Drive o NotebookLM con questo indirizzo Google, esci e accedi con Google.'
        );
      }
      throw err;
    }
  }

  if (currentUser && hasGoogleLinked) {
    const credential = await reauthenticateWithPopup(currentUser, googleProvider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(credential);
    if (!oauthCred?.accessToken) {
      throw new Error(
        'Google non ha restituito i permessi per Google Drive e NotebookLM. Riprova spuntando gli accessi richiesti.'
      );
    }
    cachedGoogleAccessToken = oauthCred.accessToken;
    return { user: credential.user, accessToken: oauthCred.accessToken };
  }

  const credential = await signInWithPopup(auth, googleProvider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(credential);
  if (!oauthCred?.accessToken) {
    throw new Error(
      'Google non ha restituito i permessi per Google Drive e NotebookLM. Riprova spuntando gli accessi richiesti.'
    );
  }
  cachedGoogleAccessToken = oauthCred.accessToken;
  return { user: credential.user, accessToken: oauthCred.accessToken };
}

export async function requestNotebookOAuthToken(): Promise<{
  user: User;
  accessToken: string;
}> {
  return requestGoogleWorkspaceOAuthToken();
}

export async function signOutFromSync(): Promise<void> {
  cachedGoogleAccessToken = null;
  await signOut(auth);
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function clampString(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function clampStringArray(
  arr: string[] | undefined,
  maxItems: number,
  maxItemLen = 400
): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => item.trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function timestampToIso(value: unknown, fallbackIso?: string): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) return value;
  return fallbackIso ?? new Date().toISOString();
}

export interface BookProjectDocData {
  ownerId: string;
  ownerEmail: string;
  collaboratorEmails: string[];
  workType?: WorkType;
  comicSpec?: ComicSpec;
  authorName: string;
  currentPhase: number;
  completedPhases: number[];
  bookWorkingTitle: string;
  bookSubtitle: string;
  seriesName?: string;
  volumeNumber?: number;
  projectFormat?: ProjectFormat;
  coverTheme: CoverTheme;
  coverMotif?: CoverMotif;
  coverTagline: string;
  bookConcept: string;
  bookMeaning?: string;
  writingGoals?: string;
  dailyWritingFrequency?: string;
  informationTypes?: string;
  genreAndTone: string;
  targetReaders: string;
  bookPromise: string;
  styleGuidelines: string;
  plannedChapterCount?: number;
  plannedStructure?: string;
  onboardingCompleted?: boolean;
  boundariesAndExclusions: string;
  materialsAndRights: string;
  publishingPreferences: string;
  collaborationRules: string;
  nextAction: string;
  confirmedFacts: string[];
  itemsToVerify: string[];
  openQuestions: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function buildBookMetadataPayload(
  state: ProjectState,
  includeCollaborators: boolean
): Record<string, unknown> {
  const reg = state.registry;
  const payload: Record<string, unknown> = {
    workType: reg.workType === 'fumetto' ? 'fumetto' : 'libro',
    comicSpec: normalizeComicSpec(reg.comicSpec),
    authorName: clampString(reg.authorName, 120),
    currentPhase: Math.max(1, Math.min(7, Number(state.currentPhase) || 1)),
    completedPhases: state.completedPhases
      .filter((p) => Number.isInteger(p) && p >= 1 && p <= 7)
      .slice(0, 7),
    bookWorkingTitle: clampString(reg.bookWorkingTitle, 200),
    bookSubtitle: clampString(reg.bookSubtitle, 260),
    seriesName: clampString(reg.seriesName, 200),
    volumeNumber: Math.max(1, Math.min(99, Math.round(Number(reg.volumeNumber) || 1))),
    projectFormat: reg.projectFormat || 'libro_singolo',
    coverTheme: reg.coverTheme || 'lapis',
    coverMotif: reg.coverMotif || 'penna',
    coverTagline: clampString(reg.coverTagline, 400),
    bookConcept: clampString(reg.bookConcept, 4000),
    bookMeaning: clampString(reg.bookMeaning, 3000),
    writingGoals: clampString(reg.writingGoals, 2000),
    dailyWritingFrequency: clampString(reg.dailyWritingFrequency, 200),
    informationTypes: clampString(reg.informationTypes, 1500),
    genreAndTone: clampString(reg.genreAndTone, 2000),
    targetReaders: clampString(reg.targetReaders, 2000),
    bookPromise: clampString(reg.bookPromise, 2000),
    styleGuidelines: clampString(reg.styleGuidelines, 3000),
    plannedChapterCount: Math.max(
      1,
      Math.min(100, Math.round(Number(reg.plannedChapterCount) || 8))
    ),
    plannedStructure: clampString(reg.plannedStructure, 3000),
    onboardingCompleted: Boolean(reg.onboardingCompleted),
    boundariesAndExclusions: clampString(reg.boundariesAndExclusions, 3000),
    materialsAndRights: clampString(reg.materialsAndRights, 3000),
    publishingPreferences: clampString(reg.publishingPreferences, 2000),
    collaborationRules: clampString(reg.collaborationRules, 2000),
    nextAction: clampString(reg.nextAction, 500),
    confirmedFacts: clampStringArray(reg.confirmedFacts, 50),
    itemsToVerify: clampStringArray(reg.itemsToVerify, 50),
    openQuestions: clampStringArray(reg.openQuestions, 50),
    updatedAt: serverTimestamp(),
  };

  if (includeCollaborators) {
    payload.collaboratorEmails = clampStringArray(
      reg.collaboratorEmails.map((e) => e.toLowerCase()),
      5,
      254
    );
  }

  return payload;
}

function comicPageDocPayload(
  bookId: string,
  ownerId: string,
  page: ComicPage
): Record<string, unknown> {
  const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };
  const unit = (value: unknown): number => clamp(value, 0, 1, 0.5);

  return {
    bookId,
    ownerId,
    chapterId: clampString(page.chapterId, 128),
    order: Math.round(clamp(page.order, 1, 500, 1)),
    title: clampString(page.title, 200),
    imageAssetId: clampString(page.imageAssetId, 128),
    imageWidthPx: Math.round(clamp(page.imageWidthPx, 0, 30000, 0)),
    imageHeightPx: Math.round(clamp(page.imageHeightPx, 0, 30000, 0)),
    imageSha256: clampString(page.imageSha256, 64),
    status: page.status,
    balloons: page.balloons.slice(0, 40).map((balloon) => ({
      id: clampString(balloon.id, 128),
      speaker: clampString(balloon.speaker, 80),
      text: clampString(balloon.text, 600),
      x: unit(balloon.x),
      y: unit(balloon.y),
      width: clamp(balloon.width, 0.05, 0.9, 0.3),
      height: clamp(balloon.height, 0.03, 0.6, 0.12),
      style: balloon.style,
      tail: balloon.tail,
    })),
    captions: page.captions.slice(0, 10).map((caption) => ({
      id: clampString(caption.id, 128),
      text: clampString(caption.text, 300),
      position: caption.position,
    })),
    sfx: page.sfx.slice(0, 20).map((effect) => ({
      id: clampString(effect.id, 128),
      text: clampString(effect.text, 80),
      x: unit(effect.x),
      y: unit(effect.y),
      rotation: clamp(effect.rotation, -45, 45, 0),
    })),
  };
}

export async function loadComicPagesFromFirestore(bookId: string): Promise<ComicPage[]> {
  const path = `books/${bookId}/pages`;
  try {
    const snapshot = await getDocs(collection(db, 'books', bookId, 'pages'));
    return normalizeComicPages(
      snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function upsertComicPageToFirestore(
  bookId: string,
  user: User,
  page: ComicPage
): Promise<void> {
  const pageId = sanitizeFirestoreId(page.id, 'page');
  const path = `books/${bookId}/pages/${pageId}`;
  const ref = doc(db, 'books', bookId, 'pages', pageId);

  try {
    const snap = await getDoc(ref);
    const payload = comicPageDocPayload(
      bookId,
      sanitizeFirestoreId(user.uid),
      page
    );
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteComicPageFromFirestore(
  bookId: string,
  pageId: string
): Promise<void> {
  const safePageId = sanitizeFirestoreId(pageId, 'page');
  const path = `books/${bookId}/pages/${safePageId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId, 'pages', safePageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface FoundBookRecord {
  bookId: string;
  isOwner: boolean;
  ownerEmail: string;
}

export interface CloudBookEntry {
  bookId: string;
  isOwner: boolean;
  ownerEmail: string;
  state: ProjectState;
}

async function seedBookSubcollectionsBatch(
  batch: ReturnType<typeof writeBatch>,
  bookId: string,
  ownerUid: string,
  state: ProjectState
): Promise<void> {
  const safeOwnerId = sanitizeFirestoreId(ownerUid);

  for (const chapter of state.chapters.slice(0, 25)) {
    const chId = sanitizeFirestoreId(chapter.id, 'cap');
    batch.set(doc(db, 'books', bookId, 'chapters', chId), {
      bookId,
      ownerId: safeOwnerId,
      order: Math.max(1, Math.min(100, chapter.order || 1)),
      title: clampString(chapter.title || 'Capitolo', 200) || 'Capitolo',
      summary: clampString(chapter.summary, 1000),
      content: clampString(chapter.content, 25000),
      status: chapter.status,
      missingDetails: clampStringArray(chapter.missingDetails, 20, 300),
      approvedAt: clampString(chapter.approvedAt, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const idea of state.ideas.slice(0, 30)) {
    const srcId = sanitizeFirestoreId(idea.id, 'src');
    batch.set(doc(db, 'books', bookId, 'sources', srcId), {
      bookId,
      ownerId: safeOwnerId,
      title: clampString(idea.title || 'Appunto', 200) || 'Appunto',
      content: clampString(idea.content || '-', 15000) || '-',
      category: idea.category,
      factType: idea.factType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const page of state.pages.slice(0, 100)) {
    const pageId = sanitizeFirestoreId(page.id, 'page');
    batch.set(doc(db, 'books', bookId, 'pages', pageId), {
      ...comicPageDocPayload(bookId, safeOwnerId, page),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const msg of state.messages.slice(-25)) {
    const msgId = sanitizeFirestoreId(msg.id, 'msg');
    batch.set(doc(db, 'books', bookId, 'messages', msgId), {
      bookId,
      ownerId: safeOwnerId,
      role: msg.role,
      content: clampString(msg.content || '...', 10000) || '...',
      phaseId: Math.max(1, Math.min(7, Number(msg.phaseId) || 1)),
      isPhaseSummary: Boolean(msg.isPhaseSummary),
      createdAt: serverTimestamp(),
    });
  }
}

export async function createBookInFirestore(
  user: User,
  localState: ProjectState
): Promise<FoundBookRecord> {
  const email = user.email?.trim() || '';
  if (!email) {
    throw new Error('L’account non ha un indirizzo email associato.');
  }

  const isDefaultLocalId =
    !localState.id ||
    localState.id === 'libro-principale' ||
    localState.id === 'book_default';
  const candidateId = isDefaultLocalId
    ? sanitizeFirestoreId(`book_${user.uid.slice(0, 12)}_${Date.now()}`, 'book')
    : sanitizeFirestoreId(localState.id, 'book');
  let targetBookId = candidateId;

  if (!isDefaultLocalId) {
    const existingRef = doc(db, 'books', candidateId);
    try {
      const existingSnap = await getDoc(existingRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as BookProjectDocData;
        if (existingData.ownerId === user.uid) {
          return {
            bookId: candidateId,
            isOwner: true,
            ownerEmail: existingData.ownerEmail,
          };
        }
        targetBookId = sanitizeFirestoreId(`${candidateId}_${user.uid.slice(0, 8)}`, 'book');
      }
    } catch {
      // Doc doesn't exist or cannot be read because unowned; fall back to a unique user-scoped ID
      targetBookId = sanitizeFirestoreId(`book_${user.uid.slice(0, 12)}_${Date.now()}`, 'book');
    }
  }

  const stateToSave: ProjectState =
    !localState.registry.authorName?.trim() && user.displayName?.trim()
      ? {
          ...localState,
          registry: {
            ...localState.registry,
            authorName: user.displayName.trim(),
          },
        }
      : localState;

  const docPath = `books/${targetBookId}`;
  const bookRef = doc(db, 'books', targetBookId);

  const initialPayload = {
    ownerId: sanitizeFirestoreId(user.uid),
    ownerEmail: email.slice(0, 254),
    ...buildBookMetadataPayload(stateToSave, true),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(bookRef, initialPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }

  const hasSubItems =
    stateToSave.chapters.length > 0 ||
    stateToSave.ideas.length > 0 ||
    stateToSave.messages.length > 0 ||
    stateToSave.pages.length > 0;
  if (hasSubItems) {
    const subBatch = writeBatch(db);
    await seedBookSubcollectionsBatch(subBatch, targetBookId, user.uid, stateToSave);
    try {
      await subBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${docPath}/messages`);
    }
  }

  return {
    bookId: targetBookId,
    isOwner: true,
    ownerEmail: email,
  };
}

export async function hydrateBookFromFirestore(
  bookId: string,
  meta: BookProjectDocData,
  fallbackState?: ProjectState
): Promise<ProjectState> {
  const base = fallbackState ?? createInitialProjectState({ id: bookId });

  const [chSnap, srcSnap, msgSnap, pageSnap] = await Promise.all([
    getDocs(query(collection(db, 'books', bookId, 'chapters'), orderBy('order', 'asc'))),
    getDocs(query(collection(db, 'books', bookId, 'sources'), orderBy('createdAt', 'desc'))),
    getDocs(query(collection(db, 'books', bookId, 'messages'), orderBy('createdAt', 'asc'))),
    getDocs(collection(db, 'books', bookId, 'pages')),
  ]);

  const chapters: BookChapter[] = chSnap.docs.map((d) => {
    const c = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      order: Number(c.order) || 1,
      title: String(c.title || 'Capitolo'),
      summary: String(c.summary || ''),
      content: String(c.content || ''),
      status: (c.status as BookChapter['status']) || 'proposta',
      missingDetails: Array.isArray(c.missingDetails) ? (c.missingDetails as string[]) : [],
      approvedAt: c.approvedAt ? String(c.approvedAt) : undefined,
      createdAt: timestampToIso(c.createdAt),
      updatedAt: timestampToIso(c.updatedAt),
    };
  });

  const ideas: IdeaNote[] = srcSnap.docs.map((d) => {
    const s = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      title: String(s.title || 'Appunto'),
      content: String(s.content || ''),
      category: (s.category as IdeaNote['category']) || 'ricordo',
      factType: (s.factType as IdeaNote['factType']) || 'ricordo_personale',
      createdAt: timestampToIso(s.createdAt),
    };
  });

  const messages: ChatMessage[] = msgSnap.docs.map((d) => {
    const m = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      role: (m.role as ChatMessage['role']) || 'assistant',
      content: String(m.content || ''),
      phaseId: Number(m.phaseId) as InterviewPhaseId,
      isPhaseSummary: Boolean(m.isPhaseSummary),
      createdAt: timestampToIso(m.createdAt),
    };
  });

  const pages = normalizeComicPages(
    pageSnap.docs.map((entry) => ({ id: entry.id, ...entry.data() }))
  );

  return mapBookDocToProjectState(bookId, meta, chapters, ideas, messages, base, pages);
}

export async function listBooksForUser(user: User): Promise<CloudBookEntry[]> {
  const booksPath = 'books';
  const email = user.email?.trim() || '';
  const docsMap = new Map<string, { data: BookProjectDocData; isOwner: boolean }>();

  try {
    const ownedSnap = await getDocs(
      query(collection(db, booksPath), where('ownerId', '==', user.uid), limit(25))
    );
    for (const d of ownedSnap.docs) {
      docsMap.set(d.id, {
        data: d.data() as BookProjectDocData,
        isOwner: true,
      });
    }

    if (email && user.emailVerified) {
      const collabLowerSnap = await getDocs(
        query(
          collection(db, booksPath),
          where('collaboratorEmails', 'array-contains', email.toLowerCase()),
          limit(25)
        )
      );
      for (const d of collabLowerSnap.docs) {
        if (!docsMap.has(d.id)) {
          const data = d.data() as BookProjectDocData;
          docsMap.set(d.id, {
            data,
            isOwner: data.ownerId === user.uid,
          });
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const results: CloudBookEntry[] = [];
  for (const [bookId, entry] of docsMap.entries()) {
    try {
      const hydrated = await hydrateBookFromFirestore(bookId, entry.data);
      results.push({
        bookId,
        isOwner: entry.isOwner,
        ownerEmail: entry.data.ownerEmail,
        state: hydrated,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `books/${bookId}`);
    }
  }

  return results.sort((a, b) =>
    (b.state.lastUpdatedAt || '').localeCompare(a.state.lastUpdatedAt || '')
  );
}

export async function findOrCreateBookForUser(
  user: User,
  localState: ProjectState
): Promise<FoundBookRecord> {
  const booksPath = 'books';
  const email = user.email?.trim() || '';
  if (!email) {
    throw new Error('L’account non ha un indirizzo email associato.');
  }

  let matchedDoc: { id: string; ownerId: string; ownerEmail: string } | null = null;

  try {
    const ownedSnap = await getDocs(
      query(collection(db, booksPath), where('ownerId', '==', user.uid), limit(1))
    );
    if (!ownedSnap.empty) {
      const d = ownedSnap.docs[0];
      const data = d.data() as BookProjectDocData;
      matchedDoc = { id: d.id, ownerId: data.ownerId, ownerEmail: data.ownerEmail };
    } else if (user.emailVerified) {
      const collabLowerSnap = await getDocs(
        query(
          collection(db, booksPath),
          where('collaboratorEmails', 'array-contains', email.toLowerCase()),
          limit(1)
        )
      );
      if (!collabLowerSnap.empty) {
        const d = collabLowerSnap.docs[0];
        const data = d.data() as BookProjectDocData;
        matchedDoc = { id: d.id, ownerId: data.ownerId, ownerEmail: data.ownerEmail };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  if (matchedDoc) {
    return {
      bookId: matchedDoc.id,
      isOwner: matchedDoc.ownerId === user.uid,
      ownerEmail: matchedDoc.ownerEmail,
    };
  }

  return createBookInFirestore(user, localState);
}

export async function deleteBookInFirestore(bookId: string): Promise<void> {
  const safeBookId = sanitizeFirestoreId(bookId, 'book');
  const path = `books/${safeBookId}`;
  try {
    const [chaptersSnap, sourcesSnap, messagesSnap, pagesSnap] = await Promise.all([
      getDocs(collection(db, 'books', safeBookId, 'chapters')),
      getDocs(collection(db, 'books', safeBookId, 'sources')),
      getDocs(collection(db, 'books', safeBookId, 'messages')),
      getDocs(collection(db, 'books', safeBookId, 'pages')),
    ]);

    // Approved chapters must transition to revisione before deletion under Firestore rules
    for (const chDoc of chaptersSnap.docs) {
      const data = chDoc.data() as { status?: string };
      if (data.status === 'approvata') {
        await updateDoc(chDoc.ref, {
          status: 'revisione',
          approvedAt: '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    const refsToDelete = [
      ...chaptersSnap.docs.map((d) => d.ref),
      ...sourcesSnap.docs.map((d) => d.ref),
      ...messagesSnap.docs.map((d) => d.ref),
      ...pagesSnap.docs.map((d) => d.ref),
    ];

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await deleteDoc(doc(db, 'books', safeBookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncBookMetadataToFirestore(
  bookId: string,
  state: ProjectState,
  isOwner: boolean
): Promise<void> {
  const path = `books/${bookId}`;
  try {
    const payload = buildBookMetadataPayload(state, isOwner);
    await updateDoc(doc(db, 'books', bookId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertChapterToFirestore(
  bookId: string,
  user: User,
  chapter: BookChapter
): Promise<void> {
  const chId = sanitizeFirestoreId(chapter.id, 'cap');
  const path = `books/${bookId}/chapters/${chId}`;
  const ref = doc(db, 'books', bookId, 'chapters', chId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        bookId,
        ownerId: sanitizeFirestoreId(user.uid),
        order: Math.max(1, Math.min(100, chapter.order || 1)),
        title: clampString(chapter.title || 'Capitolo', 200) || 'Capitolo',
        summary: clampString(chapter.summary, 1000),
        content: clampString(chapter.content, 25000),
        status: chapter.status,
        missingDetails: clampStringArray(chapter.missingDetails, 20, 300),
        approvedAt: clampString(chapter.approvedAt, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = snap.data() as { status?: string; order?: number };
    const safeOrder = Math.max(1, Math.min(100, chapter.order || 1));
    if (existing.status === 'approvata') {
      if (chapter.status === 'revisione') {
        await updateDoc(ref, {
          status: 'revisione',
          approvedAt: '',
          updatedAt: serverTimestamp(),
        });
      } else if (existing.order !== safeOrder) {
        await updateDoc(ref, {
          order: safeOrder,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    await updateDoc(ref, {
      order: safeOrder,
      title: clampString(chapter.title || 'Capitolo', 200) || 'Capitolo',
      summary: clampString(chapter.summary, 1000),
      content: clampString(chapter.content, 25000),
      status: chapter.status,
      missingDetails: clampStringArray(chapter.missingDetails, 20, 300),
      approvedAt: clampString(chapter.approvedAt, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertSourceToFirestore(
  bookId: string,
  user: User,
  idea: IdeaNote
): Promise<void> {
  const srcId = sanitizeFirestoreId(idea.id, 'src');
  const path = `books/${bookId}/sources/${srcId}`;
  const ref = doc(db, 'books', bookId, 'sources', srcId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        bookId,
        ownerId: sanitizeFirestoreId(user.uid),
        title: clampString(idea.title || 'Appunto', 200) || 'Appunto',
        content: clampString(idea.content || '-', 15000) || '-',
        category: idea.category,
        factType: idea.factType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampString(idea.title || 'Appunto', 200) || 'Appunto',
        content: clampString(idea.content || '-', 15000) || '-',
        category: idea.category,
        factType: idea.factType,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSourceFromFirestore(
  bookId: string,
  sourceId: string
): Promise<void> {
  const srcId = sanitizeFirestoreId(sourceId, 'src');
  const path = `books/${bookId}/sources/${srcId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId, 'sources', srcId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteChapterFromFirestore(
  bookId: string,
  chapterId: string
): Promise<void> {
  const chId = sanitizeFirestoreId(chapterId, 'cap');
  const path = `books/${bookId}/chapters/${chId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId, 'chapters', chId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMessageFromFirestore(
  bookId: string,
  messageId: string
): Promise<void> {
  const msgId = sanitizeFirestoreId(messageId, 'msg');
  const path = `books/${bookId}/messages/${msgId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId, 'messages', msgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearMessagesInFirestore(
  bookId: string,
  messageIds: string[]
): Promise<void> {
  if (messageIds.length === 0) return;
  const path = `books/${bookId}/messages`;
  try {
    for (let i = 0; i < messageIds.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = messageIds.slice(i, i + 400);
      for (const rawId of chunk) {
        const msgId = sanitizeFirestoreId(rawId, 'msg');
        batch.delete(doc(db, 'books', bookId, 'messages', msgId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetBookInFirestore(
  bookId: string,
  user: User,
  freshState: ProjectState,
  isOwner: boolean
): Promise<void> {
  const path = `books/${bookId}`;
  try {
    const [chaptersSnap, sourcesSnap, messagesSnap, pagesSnap] = await Promise.all([
      getDocs(collection(db, 'books', bookId, 'chapters')),
      getDocs(collection(db, 'books', bookId, 'sources')),
      getDocs(collection(db, 'books', bookId, 'messages')),
      getDocs(collection(db, 'books', bookId, 'pages')),
    ]);

    for (const chDoc of chaptersSnap.docs) {
      const data = chDoc.data() as { status?: string };
      if (data.status === 'approvata') {
        await updateDoc(chDoc.ref, {
          status: 'revisione',
          approvedAt: '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    const refsToDelete = [
      ...chaptersSnap.docs.map((d) => d.ref),
      ...sourcesSnap.docs.map((d) => d.ref),
      ...messagesSnap.docs.map((d) => d.ref),
      ...pagesSnap.docs.map((d) => d.ref),
    ];

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await updateDoc(doc(db, 'books', bookId), buildBookMetadataPayload(freshState, isOwner));
    const welcome = freshState.messages[0];
    if (welcome) {
      await appendMessageToFirestore(bookId, user, welcome);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendMessageToFirestore(
  bookId: string,
  user: User,
  msg: ChatMessage
): Promise<void> {
  const msgId = sanitizeFirestoreId(msg.id, 'msg');
  const path = `books/${bookId}/messages/${msgId}`;
  const ref = doc(db, 'books', bookId, 'messages', msgId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      bookId,
      ownerId: sanitizeFirestoreId(user.uid),
      role: msg.role,
      content: clampString(msg.content || '...', 10000) || '...',
      phaseId: Math.max(1, Math.min(7, Number(msg.phaseId) || 1)),
      isPhaseSummary: Boolean(msg.isPhaseSummary),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function mapBookDocToProjectState(
  bookId: string,
  raw: BookProjectDocData,
  chapters: BookChapter[],
  ideas: IdeaNote[],
  messages: ChatMessage[],
  prevLocalState: ProjectState,
  pages: ComicPage[] = prevLocalState.pages
): ProjectState {
  const validPhase =
    raw.currentPhase >= 1 && raw.currentPhase <= 7
      ? (raw.currentPhase as InterviewPhaseId)
      : 1;
  const completedPhases = (raw.completedPhases || []).filter(
    (p): p is InterviewPhaseId => Number.isInteger(p) && p >= 1 && p <= 7
  );

  const mappedMessages =
    messages.length > 0
      ? messages.map((m, idx) => {
          if (idx === 0 && m.id === 'msg-welcome' && !m.quickOptions) {
            return {
              ...m,
              quickOptions: {
                prompt: 'Se ti fa comodo, puoi anche scegliere uno o più spunti qui sotto:',
                options: INTERVIEW_PHASES[0].starterOptions,
                multiSelect: true,
              },
            };
          }
          return m;
        })
      : prevLocalState.messages;

  return migrateProjectState({
    ...prevLocalState,
    id: bookId,
    currentPhase: validPhase,
    completedPhases,
    chapters: [...chapters].sort((a, b) => a.order - b.order),
    pages,
    ideas,
    messages: mappedMessages,
    registry: {
      ...prevLocalState.registry,
      workType: raw.workType === 'fumetto' ? 'fumetto' : prevLocalState.registry.workType,
      comicSpec: raw.comicSpec
        ? normalizeComicSpec(raw.comicSpec)
        : prevLocalState.registry.comicSpec,
      authorName: raw.authorName ?? '',
      bookWorkingTitle: raw.bookWorkingTitle || prevLocalState.registry.bookWorkingTitle,
      bookSubtitle: raw.bookSubtitle || '',
      seriesName: raw.seriesName || '',
      volumeNumber: raw.volumeNumber || 1,
      projectFormat: raw.projectFormat || prevLocalState.registry.projectFormat || 'libro_singolo',
      coverTheme: raw.coverTheme || 'lapis',
      coverMotif: raw.coverMotif || prevLocalState.registry.coverMotif || 'penna',
      coverTagline: raw.coverTagline || '',
      collaboratorEmails: Array.isArray(raw.collaboratorEmails) ? raw.collaboratorEmails : [],
      bookConcept: raw.bookConcept || '',
      bookMeaning: raw.bookMeaning || '',
      writingGoals: raw.writingGoals || '',
      dailyWritingFrequency: raw.dailyWritingFrequency || '',
      informationTypes: raw.informationTypes || '',
      genreAndTone: raw.genreAndTone || '',
      targetReaders: raw.targetReaders || '',
      bookPromise: raw.bookPromise || '',
      styleGuidelines: raw.styleGuidelines || '',
      plannedChapterCount: raw.plannedChapterCount || prevLocalState.registry.plannedChapterCount || 8,
      plannedStructure: raw.plannedStructure || '',
      onboardingCompleted:
        typeof raw.onboardingCompleted === 'boolean'
          ? raw.onboardingCompleted
          : Boolean(raw.bookConcept || chapters.length > 0),
      boundariesAndExclusions: raw.boundariesAndExclusions || '',
      materialsAndRights: raw.materialsAndRights || '',
      publishingPreferences: raw.publishingPreferences || '',
      collaborationRules: raw.collaborationRules || prevLocalState.registry.collaborationRules,
      confirmedFacts: Array.isArray(raw.confirmedFacts) ? raw.confirmedFacts : [],
      itemsToVerify: Array.isArray(raw.itemsToVerify) ? raw.itemsToVerify : [],
      openQuestions: Array.isArray(raw.openQuestions) ? raw.openQuestions : [],
      nextAction: raw.nextAction || prevLocalState.registry.nextAction,
    },
    lastUpdatedAt: timestampToIso(raw.updatedAt, prevLocalState.lastUpdatedAt),
  });
}
