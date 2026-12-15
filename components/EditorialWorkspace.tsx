'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookImage,
  BookOpen,
  Download,
  Lightbulb,
  Loader2,
  LogOut,
  MessageSquareText,
  Sparkles,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  applyEditorialEngineOutput,
  applyOnboardingBlueprint,
  buildKdpPublishingMetadata,
  createInitialProjectState,
  createManualBookChapter,
  deleteBookChapter,
  deleteChatMessage,
  deriveCoverMotifFromState,
  getDisplayBookTitle,
  getPhaseDefinition,
  migrateProjectState,
  moveBookChapter,
  transitionChapterStatus,
  updateBookChapterManually,
  updateIdeaNote,
  type BookChapter,
  type ChatMessage,
  type CoverArtStyle,
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
  type EditorialEngineOutput,
  type IdeaCategory,
  type IdeaNote,
  type InterviewPhaseId,
  type NotebookStudioReport,
  type OnboardingBlueprintResult,
  type OnboardingWizardInput,
  type ProjectState,
  type ToneCheckResult,
} from '@/lib/editorial';
import {
  appendMessageToFirestore,
  auth,
  fetchWithFirebaseIdToken,
  clearGoogleWorkspaceAccessToken,
  completeGoogleRedirectSignIn,
  clearMessagesInFirestore,
  db,
  deleteChapterFromFirestore,
  deleteComicPageFromFirestore,
  deleteMessageFromFirestore,
  deleteSourceFromFirestore,
  findOrCreateBookForUser,
  formatFirestoreSyncErrorItalian,
  getGoogleWorkspaceAccessToken,
  mapBookDocToProjectState,
  registerWithEmailForSync,
  requestGoogleWorkspaceOAuthToken,
  resetBookInFirestore,
  sendPasswordResetForSync,
  signInWithEmailForSync,
  signInWithGoogleForSync,
  signOutFromSync,
  syncBookMetadataToFirestore,
  testConnection,
  timestampToIso,
  upsertChapterToFirestore,
  upsertComicPageToFirestore,
  upsertSourceToFirestore,
  type BookProjectDocData,
} from '@/lib/firebase';
import { renderHighResBookCoverPngBase64 } from '@/lib/coverCanvas';
import {
  clearCoverAssetForBook,
  deleteChapterPhotoForBook,
  loadChapterPhotosForBook,
  loadCoverAssetForBook,
  loadStudioReportForBook,
  resolveCoverArtworkDataUrl,
  saveChapterPhotoForBook,
  saveCoverAssetForBook,
  saveStudioReportForBook,
  type BespokeCoverAsset,
  type ChapterPhotoAttachment,
} from '@/lib/coverStorage';
import { type LinkedGoogleDriveInfo } from '@/lib/googleDrive';
import { type NotebookLmNotebookSummary } from '@/lib/notebooklmMcp';
import type { ComicPage } from '@/lib/comicModel';
import { normalizeComicPages } from '@/lib/comicModel';
import {
  materializeImportedSources,
  mergeProposedChaptersFromImport,
  type AnalyzedImportResult,
} from '@/lib/fileImport';
import {
  mergeAgentProposalsIntoState,
  type BookAgentResponse,
} from '@/lib/bookAgent';
import {
  speakWithBrowserFallback,
  splitSpeechChunks,
  stopBrowserSpeech,
} from '@/lib/voiceAudio';
import TalkAndCollectView from './TalkAndCollectView';
import IdeaCaptureView from './IdeaCaptureView';
import DocumentImportPanel from './DocumentImportPanel';
import BookAgentPanel from './BookAgentPanel';
import BookPreviewView, {
  type AudioOverviewTurn,
  type BookSubTab,
} from './BookPreviewView';
import SaveAndSyncView, { type LinkedNotebookLmInfo } from './SaveAndSyncView';
import ExportModal from './ExportModal';
import LoginView from './LoginView';
import OfflineIndicator from './OfflineIndicator';
import PhotoMemoryModal, { type PhotoSavePayload } from './PhotoMemoryModal';
import BrandSpikeMark from './BrandSpikeMark';
import FirstBookOnboarding from './FirstBookOnboarding';
import ComicStudioView from './ComicStudioView';
import BackofficeConsole from './BackofficeConsole';
import { migratedStorageKey } from '@/lib/legacyStorageMigration';

type MainTab = 'talk' | 'ideas' | 'book' | 'comic' | 'save' | 'console';

const STORAGE_KEY = 'writebook_laboratorio_editoriale_v1';
const MOTIF_STORAGE_KEY = 'writebook_cover_motif_v1';
const NOTEBOOKLM_LINK_KEY = 'writebook_notebooklm_link_v1';
const GDRIVE_LINK_KEY = 'writebook_gdrive_link_v1';
const AUTO_READ_STORAGE_KEY = 'writebook_auto_read_v1';
const LARGE_TEXT_STORAGE_KEY = 'writebook_large_text_v2';

// Una volta sola, al primo caricamento nel browser: sposta i valori salvati
// con le vecchie chiavi personali sulle chiavi neutre e rimuove le vecchie.
// Nessun dato perso per chi aveva già preferenze o collegamenti salvati.
function migrateLegacyStorageKeysOnce(): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      const nextKey = migratedStorageKey(key);
      if (!nextKey) continue;
      const value = window.localStorage.getItem(key);
      if (value !== null && window.localStorage.getItem(nextKey) === null) {
        window.localStorage.setItem(nextKey, value);
      }
      window.localStorage.removeItem(key);
    }
  } catch {
    // Memoria locale non disponibile: niente da migrare, l'app continua.
  }
}

if (typeof window !== 'undefined') {
  migrateLegacyStorageKeysOnce();
}
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export default function EditorialWorkspace() {
  const [projectState, setProjectState] = useState<ProjectState>(() =>
    createInitialProjectState()
  );
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('talk');

  // Book sub-view state lifted here for zero-lag deep links from Parla / Ricordi
  const [bookSubTab, setBookSubTab] = useState<BookSubTab>('chapters');
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [isNewChapterBuilderOpen, setIsNewChapterBuilderOpen] = useState(false);
  const [studyQuestions, setStudyQuestions] = useState<string[]>([]);

  const selectTab = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingCovers, setIsGeneratingCovers] = useState(false);
  const [isRevisingChapter, setIsRevisingChapter] = useState(false);
  const [isBuildingFullBook, setIsBuildingFullBook] = useState(false);
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [ideaFeedback, setIdeaFeedback] = useState<string | null>(null);

  const [coverProposals, setCoverProposals] = useState<CoverProposal[]>([]);
  const [manualCoverMotif, setManualCoverMotif] = useState<CoverMotif | null>(null);
  const [coverAsset, setCoverAsset] = useState<BespokeCoverAsset | null>(null);
  const [isGeneratingArtwork, setIsGeneratingArtwork] = useState(false);
  const [artworkError, setArtworkError] = useState<string | null>(null);

  const [studioReport, setStudioReport] = useState<NotebookStudioReport | null>(null);
  const [isGeneratingStudio, setIsGeneratingStudio] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  const [autoReadReplies, setAutoReadReplies] = useState(true);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const handsFreeModeRef = useRef(false);
  useEffect(() => {
    handsFreeModeRef.current = handsFreeMode;
  }, [handsFreeMode]);
  const [handsFreeListenTick, setHandsFreeListenTick] = useState(0);
  const [largeTextMode, setLargeTextMode] = useState(false);
  const [speakingItemId, setSpeakingItemId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakRunTokenRef = useRef(0);

  const [isGeneratingOverviewAudio, setIsGeneratingOverviewAudio] = useState(false);
  const [overviewAudioSrc, setOverviewAudioSrc] = useState<string | null>(null);
  const [overviewTurns, setOverviewTurns] = useState<AudioOverviewTurn[]>([]);
  const [overviewAudioError, setOverviewAudioError] = useState<string | null>(null);

  const [toneCheckResult, setToneCheckResult] = useState<ToneCheckResult | null>(null);
  const [isCheckingTone, setIsCheckingTone] = useState(false);
  const [toneCheckError, setToneCheckError] = useState<string | null>(null);

  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isBookAgentOpen, setIsBookAgentOpen] = useState(false);
  const [isPhotoMemoryOpen, setIsPhotoMemoryOpen] = useState(false);
  const [photoDefaultChapterId, setPhotoDefaultChapterId] = useState<string | null>(null);
  const [chapterPhotos, setChapterPhotos] = useState<ChapterPhotoAttachment[]>([]);

  // Firebase Auth + Firestore Sync state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [bookId, setBookId] = useState<string | null>(null);
  const [isBookOwner, setIsBookOwner] = useState(false);
  const [isBookDataReady, setIsBookDataReady] = useState(false);
  const [isFirstBookOnboardingOpen, setIsFirstBookOnboardingOpen] = useState(false);
  const [isSavingFirstBookOnboarding, setIsSavingFirstBookOnboarding] = useState(false);
  const [isSyncingAuth, setIsSyncingAuth] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Google Workspace Sync state (OAuth access token stays strictly in memory)
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [linkedNotebook, setLinkedNotebook] = useState<LinkedNotebookLmInfo | null>(null);
  const [notebookList, setNotebookList] = useState<NotebookLmNotebookSummary[]>([]);
  const [isSyncingNotebookLm, setIsSyncingNotebookLm] = useState(false);
  const googleProvisionRunRef = useRef(0);
  const [notebookLmFeedback, setNotebookLmFeedback] = useState<string | null>(null);
  const [notebookLmError, setNotebookLmError] = useState<string | null>(null);

  // Google Drive Sync state
  const [linkedDriveFolder, setLinkedDriveFolder] = useState<LinkedGoogleDriveInfo | null>(
    null
  );
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [driveFeedback, setDriveFeedback] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  const stateRef = useRef(projectState);
  useEffect(() => {
    stateRef.current = projectState;
  }, [projectState]);

  const stopCurrentAudio = useCallback(() => {
    speakRunTokenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    stopBrowserSpeech();
    setSpeakingItemId(null);
  }, []);

  const unlockAudioForMobileGesture = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined') return null;
    try {
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;
      el.setAttribute('playsinline', 'true');
      el.src = SILENT_WAV_DATA_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignora su browser che non richiedono sblocco
        });
      }
      return el;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void testConnection();

    const timer = window.setTimeout(() => {
      try {
        const savedAutoRead = window.localStorage.getItem(AUTO_READ_STORAGE_KEY);
        if (savedAutoRead === '0' || savedAutoRead === 'false') {
          setAutoReadReplies(false);
        }
        const savedLargeText = window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY);
        if (savedLargeText === '1' || savedLargeText === 'true') {
          setLargeTextMode(true);
        }
      } catch {
        // Ignora errori localStorage
      } finally {
        setHydrated(true);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      stopCurrentAudio();
    };
  }, [stopCurrentAudio]);

  useEffect(() => {
    if (!hydrated || !firebaseUser) return;
    try {
      window.localStorage.setItem(
        `${STORAGE_KEY}:${firebaseUser.uid}`,
        JSON.stringify(projectState)
      );
    } catch {
      // Ignora errori quota localStorage
    }
  }, [projectState, hydrated, firebaseUser]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(AUTO_READ_STORAGE_KEY, autoReadReplies ? '1' : '0');
    } catch {
      // Ignora
    }
  }, [autoReadReplies, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(LARGE_TEXT_STORAGE_KEY, largeTextMode ? '1' : '0');
    } catch {
      // Ignora
    }
  }, [largeTextMode, hydrated]);

  useEffect(() => {
    if (!hydrated || !firebaseUser || !manualCoverMotif) return;
    try {
      window.localStorage.setItem(
        `${MOTIF_STORAGE_KEY}:${firebaseUser.uid}`,
        manualCoverMotif
      );
    } catch {
      // Ignora
    }
  }, [manualCoverMotif, hydrated, firebaseUser]);

  useEffect(() => {
    if (!hydrated || !firebaseUser || !linkedNotebook) return;
    try {
      window.localStorage.setItem(
        `${NOTEBOOKLM_LINK_KEY}:${firebaseUser.uid}`,
        JSON.stringify(linkedNotebook)
      );
    } catch {
      // Ignora
    }
  }, [linkedNotebook, hydrated, firebaseUser]);

  useEffect(() => {
    if (!hydrated || !firebaseUser || !linkedDriveFolder) return;
    try {
      window.localStorage.setItem(
        `${GDRIVE_LINK_KEY}:${firebaseUser.uid}`,
        JSON.stringify(linkedDriveFolder)
      );
    } catch {
      // Ignora
    }
  }, [linkedDriveFolder, hydrated, firebaseUser]);

  const activeAssetKey = bookId || projectState.id;

  useEffect(() => {
    if (!hydrated || !activeAssetKey) return;
    let cancelled = false;
    void (async () => {
      const [savedCover, savedStudio, savedPhotos] = await Promise.all([
        loadCoverAssetForBook(activeAssetKey),
        loadStudioReportForBook(activeAssetKey),
        loadChapterPhotosForBook(activeAssetKey),
      ]);
      if (cancelled) return;
      setCoverAsset(savedCover);
      setStudioReport(savedStudio);
      setChapterPhotos(savedPhotos);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, activeAssetKey]);

  useEffect(() => {
    let cancelled = false;

    void completeGoogleRedirectSignIn()
      .then((user) => {
        if (!cancelled && user) {
          setHasGoogleToken(Boolean(getGoogleWorkspaceAccessToken()));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSyncError('Il collegamento con Google non è terminato. Riprova ad accedere.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setBookId(null);
      setIsBookDataReady(false);
      setIsFirstBookOnboardingOpen(false);
      setManualCoverMotif(null);
      setLinkedNotebook(null);
      setNotebookList([]);
      setLinkedDriveFolder(null);
      setNotebookLmFeedback(null);
      setNotebookLmError(null);
      setDriveFeedback(null);
      setDriveError(null);
      if (!user) {
        clearGoogleWorkspaceAccessToken();
        setHasGoogleToken(false);
        setNotebookList([]);
        setBookId(null);
        setIsBookOwner(false);
        stateRef.current = createInitialProjectState();
        setProjectState(stateRef.current);
        setLinkedNotebook(null);
        setLinkedDriveFolder(null);
        return;
      }
      setHasGoogleToken(Boolean(getGoogleWorkspaceAccessToken()));

      let seededLocal = createInitialProjectState({
        authorName: user.displayName?.trim() || '',
      });
      try {
        const accountStateKey = `${STORAGE_KEY}:${user.uid}`;
        const accountStateRaw = window.localStorage.getItem(accountStateKey);
        if (accountStateRaw) {
          const parsed = JSON.parse(accountStateRaw) as Partial<ProjectState>;
          seededLocal = migrateProjectState(parsed);
        }

        const savedMotif = window.localStorage.getItem(
          `${MOTIF_STORAGE_KEY}:${user.uid}`
        ) as CoverMotif | null;
        if (savedMotif) setManualCoverMotif(savedMotif);

        const savedNotebookRaw = window.localStorage.getItem(
          `${NOTEBOOKLM_LINK_KEY}:${user.uid}`
        );
        if (savedNotebookRaw) {
          const parsedNotebook = JSON.parse(savedNotebookRaw) as LinkedNotebookLmInfo;
          if (parsedNotebook?.notebookName) setLinkedNotebook(parsedNotebook);
        }

        const savedDriveRaw = window.localStorage.getItem(
          `${GDRIVE_LINK_KEY}:${user.uid}`
        );
        if (savedDriveRaw) {
          const parsedDrive = JSON.parse(savedDriveRaw) as LinkedGoogleDriveInfo;
          if (parsedDrive?.folderId) setLinkedDriveFolder(parsedDrive);
        }
      } catch {
        // Un progetto locale non valido non deve bloccare il login.
      }

      if (!seededLocal.registry.authorName.trim() && user.displayName?.trim()) {
        seededLocal = {
          ...seededLocal,
          registry: {
            ...seededLocal.registry,
            authorName: user.displayName.trim(),
          },
        };
      }
      stateRef.current = seededLocal;
      setProjectState(seededLocal);

      try {
        setIsSyncingAuth(true);
        setSyncError(null);
        const found = await findOrCreateBookForUser(user, seededLocal);
        setBookId(found.bookId);
        setIsBookOwner(found.isOwner);
        setSyncFeedback(
          found.isOwner
            ? 'Collegamento attivo: ogni parola e capitolo si salvano in automatico.'
            : `Collegato al libro condiviso di ${found.ownerEmail}.`
        );
      } catch (err) {
        setSyncError(formatFirestoreSyncErrorItalian(err));
      } finally {
        setIsSyncingAuth(false);
      }
    });
    return () => unsub();
  }, []);

  const shouldAutoOpenOnboarding =
    Boolean(firebaseUser) &&
    Boolean(bookId) &&
    isBookOwner &&
    isBookDataReady &&
    !projectState.registry.onboardingCompleted;
  const showFirstBookOnboarding = isFirstBookOnboardingOpen || shouldAutoOpenOnboarding;

  // Real-time Firestore sync listeners
  useEffect(() => {
    if (!firebaseUser || !bookId) return;

    let latestBookDoc: BookProjectDocData | null = null;
    let latestChapters: BookChapter[] = [];
    let latestIdeas: IdeaNote[] = [];
    let latestMessages: ChatMessage[] = [];
    let latestPages: ComicPage[] = [];
    let hasChaptersSnap = false;
    let hasIdeasSnap = false;
    let hasMessagesSnap = false;
    let hasPagesSnap = false;

    const applySnapshotMerge = () => {
      if (!latestBookDoc) return;
      const docRef = latestBookDoc;
      setProjectState((prev) =>
        mapBookDocToProjectState(
          bookId,
          docRef,
          hasChaptersSnap ? latestChapters : prev.chapters,
          hasIdeasSnap ? latestIdeas : prev.ideas,
          hasMessagesSnap && latestMessages.length > 0 ? latestMessages : prev.messages,
          prev,
          hasPagesSnap ? latestPages : prev.pages
        )
      );
    };

    const markBookDataReady = () => {
      if (latestBookDoc && hasChaptersSnap && hasIdeasSnap && hasMessagesSnap) {
        setIsBookDataReady(true);
      }
    };

    const onSnapErr = (err: Error) => {
      setSyncError(formatFirestoreSyncErrorItalian(err));
    };

    const unsubBook = onSnapshot(
      doc(db, 'books', bookId),
      (snap) => {
        if (!snap.exists()) {
          setSyncError('Il libro non è disponibile in Firestore. Aggiorna la pagina o accedi di nuovo.');
          return;
        }
        latestBookDoc = snap.data() as BookProjectDocData;
        applySnapshotMerge();
        markBookDataReady();
      },
      onSnapErr
    );

    const unsubChapters = onSnapshot(
      query(collection(db, 'books', bookId, 'chapters'), orderBy('order', 'asc')),
      (snap) => {
        hasChaptersSnap = true;
        latestChapters = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            order: Number(data.order) || 1,
            title: String(data.title || 'Capitolo'),
            summary: String(data.summary || ''),
            content: String(data.content || ''),
            status: (data.status as BookChapter['status']) || 'proposta',
            missingDetails: Array.isArray(data.missingDetails) ? data.missingDetails : [],
            approvedAt:
              typeof data.approvedAt === 'string' && data.approvedAt.trim()
                ? data.approvedAt
                : undefined,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        applySnapshotMerge();
        markBookDataReady();
      },
      onSnapErr
    );

    const unsubSources = onSnapshot(
      query(collection(db, 'books', bookId, 'sources'), orderBy('createdAt', 'asc')),
      (snap) => {
        hasIdeasSnap = true;
        latestIdeas = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || 'Appunto'),
            content: String(data.content || ''),
            category: (data.category as IdeaNote['category']) || 'ricordo',
            factType: (data.factType as IdeaNote['factType']) || 'ricordo_personale',
            createdAt: timestampToIso(data.createdAt),
          };
        });
        applySnapshotMerge();
        markBookDataReady();
      },
      onSnapErr
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'books', bookId, 'messages'), orderBy('createdAt', 'asc')),
      (snap) => {
        hasMessagesSnap = true;
        latestMessages = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            role: (data.role as 'assistant' | 'user') || 'assistant',
            content: String(data.content || ''),
            phaseId: (Number(data.phaseId) || 1) as InterviewPhaseId,
            isPhaseSummary: Boolean(data.isPhaseSummary),
            createdAt: timestampToIso(data.createdAt),
          };
        });
        applySnapshotMerge();
        markBookDataReady();
      },
      onSnapErr
    );

    const unsubPages = onSnapshot(
      collection(db, 'books', bookId, 'pages'),
      (snap) => {
        hasPagesSnap = true;
        latestPages = normalizeComicPages(
          snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        );
        applySnapshotMerge();
        markBookDataReady();
      },
      onSnapErr
    );

    return () => {
      unsubBook();
      unsubChapters();
      unsubSources();
      unsubMessages();
      unsubPages();
    };
  }, [firebaseUser, bookId]);

  const handleSpeakText = useCallback(
    async (text: string, itemId: string) => {
      if (speakingItemId === itemId) {
        stopCurrentAudio();
        return;
      }

      stopCurrentAudio();
      const runToken = ++speakRunTokenRef.current;
      const chunks = splitSpeechChunks(text, 2200);
      if (chunks.length === 0) return;

      const audio = unlockAudioForMobileGesture() ?? new Audio();
      audioRef.current = audio;
      setSpeakingItemId(itemId);

      const fallbackToDeviceVoice = (remainingText: string) => {
        if (runToken !== speakRunTokenRef.current) return;
        const started = speakWithBrowserFallback(remainingText, {
          onEnd: () => {
            if (runToken === speakRunTokenRef.current) {
              setSpeakingItemId(null);
              if (handsFreeModeRef.current && itemId.startsWith('assistant-')) {
                setHandsFreeListenTick((n) => n + 1);
              }
            }
          },
          onError: () => {
            if (runToken === speakRunTokenRef.current) {
              setSpeakingItemId(null);
            }
          },
        });
        if (!started && runToken === speakRunTokenRef.current) {
          setSpeakingItemId(null);
        }
      };

      for (let i = 0; i < chunks.length; i += 1) {
        if (runToken !== speakRunTokenRef.current) return;
        const chunk = chunks[i];
        try {
          const res = await fetchWithFirebaseIdToken('/api/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: chunk, voiceName: 'Kore' }),
          });
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            error?: string;
          };
          if (runToken !== speakRunTokenRef.current) return;
          if (!res.ok || !data.audioBase64) {
            fallbackToDeviceVoice(chunks.slice(i).join(' '));
            return;
          }

          const playedCleanly = await new Promise<boolean>((resolve) => {
            audio.src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
            audio.onended = () => resolve(true);
            audio.onerror = () => resolve(false);
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => resolve(false));
            }
          });

          if (!playedCleanly) {
            fallbackToDeviceVoice(chunks.slice(i).join(' '));
            return;
          }
        } catch {
          fallbackToDeviceVoice(chunks.slice(i).join(' '));
          return;
        }
      }

      if (runToken === speakRunTokenRef.current) {
        setSpeakingItemId(null);
        if (handsFreeModeRef.current && itemId.startsWith('assistant-')) {
          setHandsFreeListenTick((n) => n + 1);
        }
      }
    },
    [speakingItemId, stopCurrentAudio, unlockAudioForMobileGesture]
  );

  const syncEngineChangesToCloud = async (
    prevState: ProjectState,
    nextState: ProjectState,
    newMessages: ChatMessage[]
  ) => {
    if (!firebaseUser || !bookId) return;
    try {
      await syncBookMetadataToFirestore(bookId, nextState, isBookOwner);
      for (const msg of newMessages) {
        await appendMessageToFirestore(bookId, firebaseUser, msg);
      }
      const prevIdeaIds = new Set(prevState.ideas.map((i) => i.id));
      for (const idea of nextState.ideas) {
        if (!prevIdeaIds.has(idea.id)) {
          await upsertSourceToFirestore(bookId, firebaseUser, idea);
        }
      }
      for (const chapter of nextState.chapters) {
        const prevChap = prevState.chapters.find((c) => c.id === chapter.id);
        if (!prevChap || prevChap.updatedAt !== chapter.updatedAt) {
          await upsertChapterToFirestore(bookId, firebaseUser, chapter);
        }
      }
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Errore durante la sincronizzazione online.'
      );
    }
  };

  const callEditorialEngine = async (
    mode:
      | 'conversation'
      | 'phase_summary'
      | 'revise_chapter'
      | 'expand_chapter'
      | 'build_chapter_from_sources'
      | 'propose_covers'
      | 'build_full_book',
    userMessage: string,
    stateOverride?: ProjectState,
    options?: { targetChapterId?: string; selectedSourceIds?: string[] }
  ): Promise<EditorialEngineOutput | null> => {
    const activeState = stateOverride ?? stateRef.current;
    try {
      const res = await fetchWithFirebaseIdToken('/api/editorial-engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          mode,
          userMessage,
          targetChapterId: options?.targetChapterId,
          selectedSourceIds: options?.selectedSourceIds,
        }),
      });
      const data = (await res.json()) as EditorialEngineOutput & { error?: string };
      if (!res.ok || data.error) {
        setErrorMessage(
          data.error ||
            'Il Motore Editoriale non ha risposto. Riprova tra qualche secondo.'
        );
        return null;
      }
      return data;
    } catch {
      setErrorMessage(
        'Connessione assente in questo momento. I tuoi testi restano al sicuro qui.'
      );
      return null;
    }
  };

  const handleSendMessage = async (text: string) => {
    if (autoReadReplies) {
      unlockAudioForMobileGesture();
    }
    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: now,
      phaseId: projectState.currentPhase,
    };

    const stateWithUser: ProjectState = {
      ...projectState,
      messages: [...projectState.messages, userMsg],
      lastUpdatedAt: now,
    };
    setProjectState(stateWithUser);
    setIsLoading(true);
    setErrorMessage(null);

    const output = await callEditorialEngine('conversation', text, stateWithUser);
    setIsLoading(false);
    if (!output) return;

    const assistantMsg: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: output.reply,
      createdAt: new Date().toISOString(),
      phaseId: stateWithUser.currentPhase,
      isPhaseSummary: Boolean(output.readyForPhaseSummary),
      quickOptions:
        output.quickOptions && output.quickOptions.length > 0
          ? {
              options: output.quickOptions,
              multiSelect: Boolean(output.multiSelectOptions),
            }
          : undefined,
    };

    const merged = applyEditorialEngineOutput(
      {
        ...stateWithUser,
        messages: [...stateWithUser.messages, assistantMsg],
      },
      output
    );
    setProjectState(merged);
    await syncEngineChangesToCloud(projectState, merged, [userMsg, assistantMsg]);

    if (autoReadReplies) {
      void handleSpeakText(assistantMsg.content, assistantMsg.id);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    stopCurrentAudio();
    const next = deleteChatMessage(projectState, messageId);
    setProjectState(next);
    if (firebaseUser && bookId) {
      await deleteMessageFromFirestore(bookId, messageId);
      if (next.messages.length === 1 && next.messages[0].id === 'msg-welcome') {
        await appendMessageToFirestore(bookId, firebaseUser, next.messages[0]);
      }
    }
  };

  const handleClearMessages = async () => {
    stopCurrentAudio();
    const oldIds = projectState.messages.map((m) => m.id);
    const freshWelcome = createInitialProjectState().messages[0];
    const next: ProjectState = {
      ...projectState,
      messages: [
        {
          ...freshWelcome,
          phaseId: projectState.currentPhase,
          quickOptions: {
            prompt: 'Oppure scegli uno spunto qui sotto:',
            options: getPhaseDefinition(projectState.currentPhase).starterOptions,
            multiSelect: getPhaseDefinition(projectState.currentPhase).multiSelectStarter,
          },
        },
      ],
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    if (firebaseUser && bookId) {
      await clearMessagesInFirestore(bookId, oldIds);
      await appendMessageToFirestore(bookId, firebaseUser, next.messages[0]);
    }
  };

  const handleBuildFullBook = async () => {
    setIsBuildingFullBook(true);
    setErrorMessage(null);
    const output = await callEditorialEngine(
      'build_full_book',
      'Metti insieme automaticamente tutte le fonti, i ricordi e la conversazione finora per organizzare e scrivere l’intero libro con capitoli ordinati e fedeli alle mie parole.'
    );
    setIsBuildingFullBook(false);
    if (!output) return;

    const assistantMsg: ChatMessage = {
      id: `fullbook-${Date.now()}`,
      role: 'assistant',
      content: output.reply,
      createdAt: new Date().toISOString(),
      phaseId: projectState.currentPhase,
    };

    const merged = applyEditorialEngineOutput(
      {
        ...projectState,
        messages: [...projectState.messages, assistantMsg],
      },
      output
    );
    setProjectState(merged);
    if (output.studyQuestions) {
      setStudyQuestions(output.studyQuestions);
    }
    if (merged.chapters.length > 0) {
      setSelectedChapterId(merged.chapters[merged.chapters.length - 1].id);
    }
    setBookSubTab('chapters');
    selectTab('book');
    await syncEngineChangesToCloud(projectState, merged, [assistantMsg]);
  };

  const handleCreateChapterWithAI = async (
    topic: string,
    selectedSourceIds: string[]
  ) => {
    setIsCreatingChapter(true);
    setErrorMessage(null);
    const output = await callEditorialEngine(
      'build_chapter_from_sources',
      topic,
      projectState,
      { selectedSourceIds }
    );
    setIsCreatingChapter(false);
    if (!output) return;

    const merged = applyEditorialEngineOutput(projectState, output);
    setProjectState(merged);
    setIsNewChapterBuilderOpen(false);
    if (output.studyQuestions) {
      setStudyQuestions(output.studyQuestions);
    }
    if (merged.chapters.length > 0) {
      const newest = [...merged.chapters].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      )[0];
      if (newest) setSelectedChapterId(newest.id);
    }
    setBookSubTab('chapters');
    selectTab('book');
    await syncEngineChangesToCloud(projectState, merged, []);
  };

  const comicSaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const timers = comicSaveTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const persistComicPage = useCallback(
    (page: ComicPage) => {
      if (!firebaseUser || !bookId) return;
      const timers = comicSaveTimersRef.current;
      const existing = timers.get(page.id);
      if (existing) clearTimeout(existing);
      timers.set(
        page.id,
        setTimeout(() => {
          timers.delete(page.id);
          void upsertComicPageToFirestore(bookId, firebaseUser, page).catch(() => {
            setErrorMessage('Non sono riuscito a salvare la tavola. Controlla la connessione.');
          });
        }, 900)
      );
    },
    [firebaseUser, bookId]
  );

  const handleSaveComicPage = useCallback(
    (page: ComicPage) => {
      setProjectState((prev) => {
        const exists = prev.pages.some((item) => item.id === page.id);
        return {
          ...prev,
          pages: exists
            ? prev.pages.map((item) => (item.id === page.id ? page : item))
            : [...prev.pages, page],
        };
      });
      persistComicPage(page);
    },
    [persistComicPage]
  );

  const handleDeleteComicPage = useCallback(
    (pageId: string) => {
      const timer = comicSaveTimersRef.current.get(pageId);
      if (timer) {
        clearTimeout(timer);
        comicSaveTimersRef.current.delete(pageId);
      }
      setProjectState((prev) => ({
        ...prev,
        pages: prev.pages.filter((page) => page.id !== pageId),
      }));
      if (firebaseUser && bookId) {
        void deleteComicPageFromFirestore(bookId, pageId);
      }
    },
    [firebaseUser, bookId]
  );

  const handleCreateComicEpisode = useCallback(
    (title: string) => {
      const { nextState, createdChapter } = createManualBookChapter(projectState, {
        title,
        content: '',
      });
      setProjectState(nextState);
      if (firebaseUser && bookId) {
        void upsertChapterToFirestore(bookId, firebaseUser, createdChapter).catch(() => {
          setErrorMessage('Non sono riuscito a salvare l’episodio. Controlla la connessione.');
        });
      }
    },
    [projectState, firebaseUser, bookId]
  );

  const handleCreateManualChapter = async (title: string, content: string) => {
    const { nextState, createdChapter } = createManualBookChapter(projectState, {
      title,
      content,
    });
    setProjectState(nextState);
    setIsNewChapterBuilderOpen(false);
    setSelectedChapterId(createdChapter.id);
    setBookSubTab('chapters');
    selectTab('book');
    if (firebaseUser && bookId) {
      await upsertChapterToFirestore(bookId, firebaseUser, createdChapter);
    }
  };

  const handleGenerateOverviewAudio = async (focusChapterId?: string) => {
    setIsGeneratingOverviewAudio(true);
    setOverviewAudioError(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/audio-overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookId, focusChapterId }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        turns?: AudioOverviewTurn[];
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        setOverviewAudioError(
          data.error || 'Non riesco a preparare il racconto audio in questo momento.'
        );
        return;
      }
      setOverviewAudioSrc(
        `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
      );
      setOverviewTurns(data.turns ?? []);
    } catch {
      setOverviewAudioError(
        'Connessione assente durante la creazione del racconto audio.'
      );
    } finally {
      setIsGeneratingOverviewAudio(false);
    }
  };

  const handleRequestCoverProposals = async () => {
    setIsGeneratingCovers(true);
    setErrorMessage(null);
    const output = await callEditorialEngine(
      'propose_covers',
      'Proponi 3 idee diverse di titolo, sottotitolo, frase di copertina e simbolo grafico basate solo su ciò che ho raccontato finora.'
    );
    setIsGeneratingCovers(false);
    if (output?.coverProposals && output.coverProposals.length > 0) {
      setCoverProposals(output.coverProposals);
    }
  };

  const handleChangeCoverFields = (patch: {
    bookWorkingTitle?: string;
    bookSubtitle?: string;
    coverTagline?: string;
    coverTheme?: CoverTheme;
    coverMotif?: CoverMotif;
  }) => {
    if (patch.coverMotif) {
      setManualCoverMotif(patch.coverMotif);
    }
    const next: ProjectState = {
      ...projectState,
      registry: {
        ...projectState.registry,
        ...(patch.bookWorkingTitle !== undefined
          ? { bookWorkingTitle: patch.bookWorkingTitle }
          : {}),
        ...(patch.bookSubtitle !== undefined
          ? { bookSubtitle: patch.bookSubtitle }
          : {}),
        ...(patch.coverTagline !== undefined
          ? { coverTagline: patch.coverTagline }
          : {}),
        ...(patch.coverTheme !== undefined
          ? { coverTheme: patch.coverTheme }
          : {}),
        ...(patch.coverMotif !== undefined
          ? { coverMotif: patch.coverMotif }
          : {}),
      },
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    if (firebaseUser && bookId) {
      void syncBookMetadataToFirestore(bookId, next, isBookOwner);
    }
  };

  const handleUpdateBookPurpose = async (patch: {
    bookWorkingTitle?: string;
    bookConcept?: string;
    bookMeaning?: string;
    writingGoals?: string;
    targetReaders?: string;
  }) => {
    const next: ProjectState = {
      ...projectState,
      registry: {
        ...projectState.registry,
        ...(patch.bookWorkingTitle !== undefined
          ? { bookWorkingTitle: patch.bookWorkingTitle }
          : {}),
        ...(patch.bookConcept !== undefined ? { bookConcept: patch.bookConcept } : {}),
        ...(patch.bookMeaning !== undefined ? { bookMeaning: patch.bookMeaning } : {}),
        ...(patch.writingGoals !== undefined ? { writingGoals: patch.writingGoals } : {}),
        ...(patch.targetReaders !== undefined ? { targetReaders: patch.targetReaders } : {}),
      },
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    if (firebaseUser && bookId) {
      await syncBookMetadataToFirestore(bookId, next, isBookOwner);
    }
  };

  const handleApplyCoverProposal = (proposal: CoverProposal) => {
    if (proposal.coverMotif) {
      setManualCoverMotif(proposal.coverMotif);
    }
    handleChangeCoverFields({
      bookWorkingTitle: proposal.title,
      bookSubtitle: proposal.subtitle,
      coverTagline: proposal.tagline,
      coverTheme: proposal.coverTheme,
      coverMotif: proposal.coverMotif,
    });
    if (proposal.backCoverBlurb || proposal.artStyle || proposal.artDirection) {
      const nextAsset: BespokeCoverAsset = {
        ...(coverAsset ?? {
          bookId: activeAssetKey,
          artStyle: proposal.artStyle ?? 'incisione',
          updatedAt: new Date().toISOString(),
        }),
        bookId: activeAssetKey,
        artStyle: proposal.artStyle ?? coverAsset?.artStyle ?? 'incisione',
        artDirectionNote: proposal.artDirection || coverAsset?.artDirectionNote,
        backCoverBlurb: proposal.backCoverBlurb || coverAsset?.backCoverBlurb,
        updatedAt: new Date().toISOString(),
      };
      setCoverAsset(nextAsset);
      void saveCoverAssetForBook(activeAssetKey, nextAsset);
    }
  };

  const handleGenerateCoverArtwork = async (
    artStyle: CoverArtStyle,
    refinementInstruction?: string
  ) => {
    setIsGeneratingArtwork(true);
    setArtworkError(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/generate-cover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          artStyle,
          refinementInstruction,
        }),
      });
      const data = (await res.json()) as {
        artTitle?: string;
        artDirectionNote?: string;
        suggestedSpineTitle?: string;
        backCoverBlurb?: string;
        artStyle?: CoverArtStyle;
        svgMarkup?: string;
        error?: string;
      };
      if (!res.ok || data.error || !data.svgMarkup) {
        setArtworkError(
          data.error || 'Non è stato possibile disegnare la copertina in questo momento.'
        );
        return;
      }
      const nextAsset: BespokeCoverAsset = {
        bookId: activeAssetKey,
        artStyle: data.artStyle ?? artStyle,
        artTitle: data.artTitle,
        artDirectionNote: data.artDirectionNote,
        suggestedSpineTitle: data.suggestedSpineTitle,
        backCoverBlurb: data.backCoverBlurb || coverAsset?.backCoverBlurb,
        svgMarkup: data.svgMarkup,
        customImageDataUrl: undefined,
        updatedAt: new Date().toISOString(),
      };
      setCoverAsset(nextAsset);
      await saveCoverAssetForBook(activeAssetKey, nextAsset);
    } catch {
      setArtworkError(
        'Connessione assente durante la creazione dell’illustrazione di copertina.'
      );
    } finally {
      setIsGeneratingArtwork(false);
    }
  };

  const handleUploadCustomCoverImage = async (dataUrl: string, fileName: string) => {
    setArtworkError(null);
    const nextAsset: BespokeCoverAsset = {
      ...(coverAsset ?? {
        bookId: activeAssetKey,
        artStyle: 'minimale',
        updatedAt: new Date().toISOString(),
      }),
      bookId: activeAssetKey,
      artTitle: fileName,
      customImageDataUrl: dataUrl,
      updatedAt: new Date().toISOString(),
    };
    setCoverAsset(nextAsset);
    await saveCoverAssetForBook(activeAssetKey, nextAsset);
  };

  const handleUpdateBackCoverBlurb = async (blurb: string) => {
    const nextAsset: BespokeCoverAsset = {
      ...(coverAsset ?? {
        bookId: activeAssetKey,
        artStyle: 'incisione',
        updatedAt: new Date().toISOString(),
      }),
      bookId: activeAssetKey,
      backCoverBlurb: blurb,
      updatedAt: new Date().toISOString(),
    };
    setCoverAsset(nextAsset);
    await saveCoverAssetForBook(activeAssetKey, nextAsset);
  };

  const handleClearArtwork = async () => {
    setArtworkError(null);
    setCoverAsset(null);
    await clearCoverAssetForBook(activeAssetKey);
  };

  const handleGenerateStudioReport = async (includeWebResearch: boolean) => {
    setIsGeneratingStudio(true);
    setStudioError(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/notebook-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          includeWebResearch,
        }),
      });
      const data = (await res.json()) as {
        report?: NotebookStudioReport;
        error?: string;
      };
      if (!res.ok || data.error || !data.report) {
        setStudioError(
          data.error || 'Non è stato possibile preparare lo Studio & Ricerca.'
        );
        return;
      }
      setStudioReport(data.report);
      await saveStudioReportForBook(activeAssetKey, data.report);
    } catch {
      setStudioError('Connessione assente durante l’analisi dello Studio & Ricerca.');
    } finally {
      setIsGeneratingStudio(false);
    }
  };

  const handleAnswerStudioQuestion = (question: string) => {
    const now = new Date().toISOString();
    const promptMsg: ChatMessage = {
      id: `studio-q-${Date.now()}`,
      role: 'assistant',
      phaseId: projectState.currentPhase,
      createdAt: now,
      content: `Approfondiamo insieme questo punto dal tuo Studio di Ricerca:\n\n«${question}»\n\nRaccontamelo qui sotto o premi il microfono: lo userò subito per arricchire i tuoi capitoli.`,
    };
    const next: ProjectState = {
      ...projectState,
      messages: [...projectState.messages, promptMsg],
      lastUpdatedAt: now,
    };
    setProjectState(next);
    selectTab('talk');
    void syncEngineChangesToCloud(projectState, next, [promptMsg]);
  };

  const handleApproveChapter = async (chapterId: string) => {
    const nextChapters = projectState.chapters.map((c) =>
      c.id === chapterId ? transitionChapterStatus(c, 'approvata') : c
    );
    const next: ProjectState = {
      ...projectState,
      chapters: nextChapters,
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    const updated = nextChapters.find((c) => c.id === chapterId);
    if (firebaseUser && bookId && updated) {
      await upsertChapterToFirestore(bookId, firebaseUser, updated);
    }
  };

  const handleUnlockChapter = async (chapterId: string) => {
    const nextChapters = projectState.chapters.map((c) =>
      c.id === chapterId
        ? transitionChapterStatus(c, 'revisione', { explicitUnlock: true })
        : c
    );
    const next: ProjectState = {
      ...projectState,
      chapters: nextChapters,
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    const updated = nextChapters.find((c) => c.id === chapterId);
    if (firebaseUser && bookId && updated) {
      await upsertChapterToFirestore(bookId, firebaseUser, updated);
    }
  };

  const handleUpdateChapterManual = async (
    chapterId: string,
    patch: { title: string; summary: string; content: string }
  ) => {
    const next = updateBookChapterManually(projectState, chapterId, patch);
    setProjectState(next);
    const updated = next.chapters.find((c) => c.id === chapterId);
    if (firebaseUser && bookId && updated) {
      await upsertChapterToFirestore(bookId, firebaseUser, updated);
    }
  };

  const handleDeleteChapter = async (chapterId: string) => {
    try {
      const next = deleteBookChapter(projectState, chapterId);
      setProjectState(next);
      if (selectedChapterId === chapterId) {
        setSelectedChapterId(next.chapters[0]?.id ?? null);
      }
      if (firebaseUser && bookId) {
        await deleteChapterFromFirestore(bookId, chapterId);
        for (const ch of next.chapters) {
          await upsertChapterToFirestore(bookId, firebaseUser, ch);
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossibile eliminare questo capitolo.'
      );
    }
  };

  const handleMoveChapter = async (chapterId: string, direction: 'up' | 'down') => {
    const prev = projectState;
    const next = moveBookChapter(prev, chapterId, direction);
    if (next === prev) return;
    setProjectState(next);
    if (firebaseUser && bookId) {
      for (const ch of next.chapters) {
        const prevCh = prev.chapters.find((p) => p.id === ch.id);
        if (!prevCh || prevCh.order !== ch.order) {
          await upsertChapterToFirestore(bookId, firebaseUser, ch);
        }
      }
    }
  };

  const handleRequestChapterRevision = async (
    chapterId: string,
    instruction: string,
    mode: 'revise_chapter' | 'expand_chapter' = 'revise_chapter'
  ) => {
    setIsRevisingChapter(true);
    setErrorMessage(null);
    const output = await callEditorialEngine(
      mode,
      instruction,
      projectState,
      { targetChapterId: chapterId }
    );
    setIsRevisingChapter(false);
    if (!output) return;

    const merged = applyEditorialEngineOutput(projectState, output);
    setProjectState(merged);
    if (output.studyQuestions) {
      setStudyQuestions(output.studyQuestions);
    }
    await syncEngineChangesToCloud(projectState, merged, []);
  };

  const handleSaveIdea = async (
    ideaInput: Omit<IdeaNote, 'id' | 'createdAt'>,
    askAssistant: boolean
  ) => {
    const now = new Date().toISOString();
    const newIdea: IdeaNote = {
      id: `src_${Date.now()}`,
      createdAt: now,
      ...ideaInput,
    };

    const nextWithIdea: ProjectState = {
      ...projectState,
      ideas: [...projectState.ideas, newIdea],
      lastUpdatedAt: now,
    };
    setProjectState(nextWithIdea);
    setIdeaFeedback(null);

    if (firebaseUser && bookId) {
      await upsertSourceToFirestore(bookId, firebaseUser, newIdea);
    }

    if (askAssistant) {
      setIsLoading(true);
      setErrorMessage(null);
      const output = await callEditorialEngine(
        'conversation',
        `Nuovo appunto classificato dall'autore [${newIdea.category} / ${newIdea.factType}] "${newIdea.title}": ${newIdea.content}`,
        nextWithIdea
      );
      setIsLoading(false);
      if (output) {
        setIdeaFeedback(output.reply);
        const merged = applyEditorialEngineOutput(nextWithIdea, output);
        setProjectState(merged);
        if (merged.chapters.length > nextWithIdea.chapters.length) {
          setSelectedChapterId(merged.chapters[merged.chapters.length - 1].id);
        }
        await syncEngineChangesToCloud(nextWithIdea, merged, []);
      }
    }
  };

  const handleSavePhotoMemory = async (payload: PhotoSavePayload) => {
    const now = new Date().toISOString();
    const newIdea: IdeaNote = {
      id: `src_${Date.now()}`,
      createdAt: now,
      ...payload.idea,
    };

    const nextWithIdea: ProjectState = {
      ...projectState,
      ideas: [...projectState.ideas, newIdea],
      lastUpdatedAt: now,
    };
    setProjectState(nextWithIdea);

    if (firebaseUser && bookId) {
      await upsertSourceToFirestore(bookId, firebaseUser, newIdea);
    }

    if (payload.attachToChapterId && payload.photoDataUrl && activeAssetKey) {
      const cleanCaption =
        newIdea.content.replace(/^\[Ricordo fotografico[^\]]*\]\s*/i, '').trim() ||
        newIdea.content;
      const updatedPhotos = await saveChapterPhotoForBook(activeAssetKey, {
        id: `photo_${Date.now()}`,
        bookId: activeAssetKey,
        chapterId: payload.attachToChapterId,
        title: newIdea.title,
        caption: cleanCaption,
        eraOrPlaceHint: payload.eraOrPlaceHint,
        dataUrl: payload.photoDataUrl,
        createdAt: now,
      });
      setChapterPhotos(updatedPhotos);
      setSelectedChapterId(payload.attachToChapterId);
      setBookSubTab('chapters');
      selectTab('book');
      return;
    }

    if (payload.alsoCreateChapter) {
      setIsCreatingChapter(true);
      setErrorMessage(null);
      const output = await callEditorialEngine(
        'build_chapter_from_sources',
        `Trasforma questo ricordo raccontato da una fotografia ("${newIdea.title}") in un capitolo fedele alle parole dell'autore:\n\n${newIdea.content}`,
        nextWithIdea,
        { selectedSourceIds: [newIdea.id] }
      );
      setIsCreatingChapter(false);
      if (output) {
        const merged = applyEditorialEngineOutput(nextWithIdea, output);
        setProjectState(merged);
        if (merged.chapters.length > 0) {
          const newest = [...merged.chapters].sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
          )[0];
          if (newest) setSelectedChapterId(newest.id);
        }
        setBookSubTab('chapters');
        selectTab('book');
        await syncEngineChangesToCloud(nextWithIdea, merged, []);
      }
    } else {
      selectTab('ideas');
    }
  };

  const handleDeleteChapterPhoto = async (photoId: string) => {
    if (!activeAssetKey) return;
    const updated = await deleteChapterPhotoForBook(activeAssetKey, photoId);
    setChapterPhotos(updated);
  };

  const handleUpdateIdea = async (
    ideaId: string,
    patch: {
      title?: string;
      content?: string;
      factType?: IdeaNote['factType'];
      category?: IdeaCategory;
    }
  ) => {
    const next = updateIdeaNote(projectState, ideaId, patch);
    setProjectState(next);
    const updated = next.ideas.find((i) => i.id === ideaId);
    if (firebaseUser && bookId && updated) {
      await upsertSourceToFirestore(bookId, firebaseUser, updated);
    }
  };

  const handleTurnIdeaIntoChapter = async (idea: IdeaNote) => {
    await handleCreateChapterWithAI(
      `Trasforma questo appunto dell'autore ([${idea.factType}] "${idea.title}") in un capitolo proposto fedele alle sue parole e senza inventare fatti:\n\n${idea.content}`,
      [idea.id]
    );
  };

  const handleBuildChapterFromIdeas = async (ideaIds: string[]) => {
    const selectedTitles = projectState.ideas
      .filter((i) => ideaIds.includes(i.id))
      .map((i) => i.title)
      .join(', ');
    await handleCreateChapterWithAI(
      `Unisci in modo naturale e ordinato i seguenti ricordi e fatti reali dell'autore (${selectedTitles}) in un unico capitolo coerente, senza inventare nulla.`,
      ideaIds
    );
  };

  const handleDeleteIdea = async (ideaId: string) => {
    setProjectState((prev) => ({
      ...prev,
      ideas: prev.ideas.filter((i) => i.id !== ideaId),
      lastUpdatedAt: new Date().toISOString(),
    }));
    if (firebaseUser && bookId) {
      await deleteSourceFromFirestore(bookId, ideaId);
    }
  };

  const handleCheckTone = async () => {
    setIsCheckingTone(true);
    setToneCheckError(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/tone-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookId }),
      });
      const data = (await res.json()) as ToneCheckResult & { error?: string };
      if (!res.ok || data.error) {
        setToneCheckError(
          data.error || 'Non è stato possibile completare il controllo dello stile.'
        );
        return;
      }
      setToneCheckResult(data);
    } catch {
      setToneCheckError('Connessione assente durante il controllo dello stile.');
    } finally {
      setIsCheckingTone(false);
    }
  };

  const handleSignInEmail = async (identifier: string, password: string) => {
    setIsSyncingAuth(true);
    setSyncError(null);
    try {
      await signInWithEmailForSync(identifier, password);
    } catch (err) {
      setIsSyncingAuth(false);
      throw err;
    }
  };

  const handleRegisterEmail = async (
    identifier: string,
    password: string,
    displayName: string
  ) => {
    setIsSyncingAuth(true);
    setSyncError(null);
    try {
      await registerWithEmailForSync(identifier, password, displayName);
    } catch (err) {
      setIsSyncingAuth(false);
      throw err;
    }
  };

  const handleSendPasswordReset = async (identifier: string) => {
    await sendPasswordResetForSync(identifier);
  };

  const handleSignInGoogle = async () => {
    setIsSyncingAuth(true);
    setSyncError(null);
    try {
      await signInWithGoogleForSync();
      setHasGoogleToken(Boolean(getGoogleWorkspaceAccessToken()));
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      setSyncError(
        code === 'auth/unauthorized-domain'
          ? 'L’accesso con Google non è attivo su questo dominio: aggiungilo ai domini autorizzati nella console Firebase. Con email e password puoi entrare subito.'
          : 'Accesso con Google annullato o non riuscito. Riprova tra qualche secondo.'
      );
      setIsSyncingAuth(false);
      throw err;
    }
  };

  const handleSignOut = async () => {
    stopCurrentAudio();
    await signOutFromSync();
    setBookId(null);
    setIsBookDataReady(false);
    setIsFirstBookOnboardingOpen(false);
    setHasGoogleToken(false);
    setNotebookList([]);
    setLinkedNotebook(null);
    setLinkedDriveFolder(null);
    setNotebookLmFeedback(null);
    setNotebookLmError(null);
    setDriveFeedback(null);
    setDriveError(null);
    setSyncFeedback(null);
    setSyncError(null);
    setCoverProposals([]);
    setCoverAsset(null);
    setArtworkError(null);
    setStudioReport(null);
    setStudioError(null);
    setSelectedChapterId(null);
    setProjectState(createInitialProjectState());
    if (typeof window !== 'undefined' && firebaseUser) {
      try {
        window.localStorage.removeItem(`${STORAGE_KEY}:${firebaseUser.uid}`);
        window.localStorage.removeItem(`${MOTIF_STORAGE_KEY}:${firebaseUser.uid}`);
        window.localStorage.removeItem(`${NOTEBOOKLM_LINK_KEY}:${firebaseUser.uid}`);
        window.localStorage.removeItem(`${GDRIVE_LINK_KEY}:${firebaseUser.uid}`);
      } catch {
        // Ignora
      }
    }
  };

  const handleCompleteFirstBookOnboarding = async (
    input: OnboardingWizardInput,
    blueprint?: OnboardingBlueprintResult
  ) => {
    if (!firebaseUser || !bookId || !isBookOwner) {
      throw new Error('Il tuo account non ha ancora un libro personale pronto.');
    }

    setIsSavingFirstBookOnboarding(true);
    setSyncError(null);
    try {
      const current = stateRef.current;
      const nextState = applyOnboardingBlueprint(current, input, blueprint);
      const currentChapterIds = new Set(current.chapters.map((chapter) => chapter.id));
      const newChapters = nextState.chapters.filter(
        (chapter) => !currentChapterIds.has(chapter.id)
      );

      await Promise.all(
        newChapters.map((chapter) =>
          upsertChapterToFirestore(bookId, firebaseUser, chapter)
        )
      );

      const hasAuthorMessages = current.messages.some((message) => message.role === 'user');
      if (!hasAuthorMessages) {
        await deleteMessageFromFirestore(bookId, 'msg-welcome');
        const welcomeMessage = nextState.messages[0];
        if (welcomeMessage) {
          await appendMessageToFirestore(bookId, firebaseUser, welcomeMessage);
        }
      } else {
        const previousMessageIds = new Set(current.messages.map((message) => message.id));
        const newMessages = nextState.messages.filter(
          (message) => !previousMessageIds.has(message.id)
        );
        await Promise.all(
          newMessages.map((message) =>
            appendMessageToFirestore(bookId, firebaseUser, message)
          )
        );
      }

      // Mark setup complete only after the actual chapters and welcome message are saved.
      await syncBookMetadataToFirestore(bookId, nextState, true);
      stateRef.current = nextState;
      setProjectState(nextState);
      setIsFirstBookOnboardingOpen(false);
      setSyncFeedback('Il tuo spazio è pronto. Puoi iniziare a raccontare il libro.');
    } finally {
      setIsSavingFirstBookOnboarding(false);
    }
  };

  const handleSkipFirstBookOnboarding = async () => {
    if (!firebaseUser || !bookId || !isBookOwner) {
      throw new Error('Il tuo account non ha ancora un libro personale pronto.');
    }

    const current = stateRef.current;
    const nextState: ProjectState = {
      ...current,
      registry: {
        ...current.registry,
        onboardingCompleted: true,
        nextAction: 'Inizia a raccontare la tua idea o chiedi all’assistente la prima domanda.',
      },
      lastUpdatedAt: new Date().toISOString(),
    };

    setIsSavingFirstBookOnboarding(true);
    try {
      await syncBookMetadataToFirestore(bookId, nextState, true);
      stateRef.current = nextState;
      setProjectState(nextState);
      setIsFirstBookOnboardingOpen(false);
    } finally {
      setIsSavingFirstBookOnboarding(false);
    }
  };

  const fetchNotebookListWithToken = async (token: string): Promise<boolean> => {
    try {
      const firebaseIdToken = await auth.currentUser?.getIdToken();
      if (!firebaseIdToken) {
        setNotebookLmError('Accedi al tuo account per collegare Google NotebookLM.');
        return false;
      }
      const res = await fetchWithFirebaseIdToken('/api/notebooklm-mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-ID-Token': firebaseIdToken,
        },
        body: JSON.stringify({ action: 'list_notebooks' }),
      });
      const data = (await res.json()) as {
        notebooks?: NotebookLmNotebookSummary[];
        error?: string;
        needsAuth?: boolean;
      };
      if (!res.ok || data.error) {
        if (res.status === 401 || data.needsAuth) {
          clearGoogleWorkspaceAccessToken();
          setHasGoogleToken(false);
        }
        setNotebookLmError(
          data.error || 'Non riesco a leggere i taccuini su Google NotebookLM.'
        );
        return false;
      }
      setNotebookList(data.notebooks ?? []);
      return true;
    } catch {
      setNotebookLmError('Connessione assente durante la lettura di Google NotebookLM.');
      return false;
    }
  };

  const handleConnectNotebookLm = async () => {
    setIsSyncingNotebookLm(true);
    setNotebookLmError(null);
    setNotebookLmFeedback(null);
    try {
      const { accessToken } = await requestGoogleWorkspaceOAuthToken();
      setHasGoogleToken(true);
      const notebookListLoaded = await fetchNotebookListWithToken(accessToken);
      if (notebookListLoaded) {
        setNotebookLmFeedback(
          'Collegamento con Google NotebookLM pronto! Ora puoi inviare i tuoi ricordi e capitoli.'
        );
      }
    } catch (err) {
      setNotebookLmError(
        err instanceof Error
          ? err.message
          : 'Autorizzazione Google NotebookLM annullata o non completata.'
      );
    } finally {
      setIsSyncingNotebookLm(false);
    }
  };

  const handleSyncToNotebookLm = async (
    selectedNotebookName?: string,
    stateOverride?: ProjectState
  ): Promise<{ ok: boolean; error?: string }> => {
    setIsSyncingNotebookLm(true);
    setNotebookLmError(null);
    setNotebookLmFeedback(null);
    const activeProjectState = stateOverride ?? stateRef.current;
    try {
      let token = getGoogleWorkspaceAccessToken();
      if (!token) {
        const resAuth = await requestGoogleWorkspaceOAuthToken();
        token = resAuth.accessToken;
        setHasGoogleToken(true);
      }

      const firebaseIdToken = await auth.currentUser?.getIdToken();
      if (!firebaseIdToken) {
        throw new Error('Accedi al tuo account per sincronizzare il libro con NotebookLM.');
      }
      const res = await fetchWithFirebaseIdToken('/api/notebooklm-mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-ID-Token': firebaseIdToken,
        },
        body: JSON.stringify({
          action: 'sync_book',
          notebookName: selectedNotebookName || undefined,
          bookId: activeProjectState.id,
        }),
      });
      const data = (await res.json()) as {
        notebookName?: string;
        displayName?: string;
        notebookUrl?: string;
        createdCount?: number;
        totalSourcesCount?: number;
        error?: string;
        needsAuth?: boolean;
      };

      if (!res.ok || data.error || !data.notebookName) {
        if (res.status === 401 || data.needsAuth) {
          clearGoogleWorkspaceAccessToken();
          setHasGoogleToken(false);
        }
        const msg =
          data.error || 'Impossibile completare l’invio verso Google NotebookLM.';
        setNotebookLmError(msg);
        return { ok: false, error: msg };
      }

      const info: LinkedNotebookLmInfo = {
        notebookName: data.notebookName,
        displayName:
          data.displayName ||
          getDisplayBookTitle(activeProjectState.registry.bookWorkingTitle),
        notebookUrl: data.notebookUrl || 'https://notebooklm.google.com',
        lastSyncedAt: new Date().toISOString(),
        totalSourcesCount: data.totalSourcesCount ?? 0,
      };
      setLinkedNotebook(info);
      setNotebookLmFeedback(
        (data.createdCount ?? 0) > 0
          ? `Fatto! Inviate ${data.createdCount} nuove fonti nel taccuino «${info.displayName}» su Google NotebookLM (${info.totalSourcesCount} fonti attive).`
          : `Il taccuino «${info.displayName}» su Google NotebookLM è già aggiornato (${info.totalSourcesCount} fonti attive).`
      );
      await fetchNotebookListWithToken(token);
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Errore durante l’invio verso Google NotebookLM.';
      setNotebookLmError(msg);
      return { ok: false, error: msg };
    } finally {
      setIsSyncingNotebookLm(false);
    }
  };

  const openFileImportView = () => {
    selectTab('ideas');
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        const el = document.getElementById('document-ocr-uploader');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 60);
    }
  };

  const handleApplyImportedResult = async (
    result: AnalyzedImportResult,
    selectedSourceIndices: number[],
    includeProposedChapters: boolean,
    alsoSyncNotebookLm: boolean
  ) => {
    const current = stateRef.current;
    const pickedSources = selectedSourceIndices
      .map((idx) => result.extractedSources[idx])
      .filter((s): s is AnalyzedImportResult['extractedSources'][number] =>
        Boolean(s)
      );

    const newIdeas = materializeImportedSources(pickedSources);
    const { nextChapters, changedChapters } = includeProposedChapters
      ? mergeProposedChaptersFromImport(current.chapters, result.proposedChapters)
      : { nextChapters: current.chapters, changedChapters: [] };

    if (newIdeas.length === 0 && changedChapters.length === 0) {
      throw new Error(
        'Seleziona almeno un ricordo estratto oppure lascia attiva la preparazione dei capitoli.'
      );
    }

    const nextState: ProjectState = {
      ...current,
      ideas: [...current.ideas, ...newIdeas],
      chapters: nextChapters,
      registry: {
        ...current.registry,
        nextAction:
          changedChapters.length > 0
            ? `Rivedere e approvare il capitolo «${changedChapters[0].title}» in Il Mio Libro.`
            : current.registry.nextAction,
      },
      lastUpdatedAt: new Date().toISOString(),
    };

    stateRef.current = nextState;
    setProjectState(nextState);
    setErrorMessage(null);

    if (changedChapters.length > 0) {
      setSelectedChapterId(changedChapters[0].id);
    }
    if (result.assistantFollowUpQuestion) {
      setIdeaFeedback(result.assistantFollowUpQuestion);
    }

    await syncEngineChangesToCloud(current, nextState, []);

    if (alsoSyncNotebookLm) {
      const syncResult = await handleSyncToNotebookLm(undefined, nextState);
      if (!syncResult.ok) {
        setErrorMessage(
          `I testi sono già salvati nel tuo libro, ma Google NotebookLM ha restituito un avviso: ${
            syncResult.error || 'apri la scheda Salva per completare l’accesso.'
          }`
        );
      }
    }
  };

  const handleConnectGoogleDrive = async () => {
    setIsSyncingDrive(true);
    setDriveError(null);
    setDriveFeedback(null);
    try {
      if (!bookId) throw new Error('Apri un libro prima di collegare Google Drive.');
      const { accessToken } = await requestGoogleWorkspaceOAuthToken();
      setHasGoogleToken(true);
      const res = await fetchWithFirebaseIdToken('/api/google-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action: 'list_folder', bookId }),
      });
      const data = (await res.json()) as {
        folder?: { id: string; name: string; url: string } | null;
        error?: string;
        needsAuth?: boolean;
      };
      if (!res.ok || data.error) {
        if (res.status === 401 || data.needsAuth) {
          clearGoogleWorkspaceAccessToken();
          setHasGoogleToken(false);
        }
        setDriveError(data.error || 'Non riesco a collegare Google Drive in questo momento.');
        return;
      }
      if (data.folder?.id) {
        setLinkedDriveFolder((prev) => ({
          ...(prev ?? { lastSyncedAt: new Date().toISOString() }),
          folderId: data.folder!.id,
          folderName: data.folder!.name,
          folderUrl: data.folder!.url,
        }));
      }
      setDriveFeedback(
        'Google Drive collegato! Ora puoi salvare con un clic Google Doc, PDF e Copertina nella tua cartella.'
      );
    } catch (err) {
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Autorizzazione Google Drive annullata o non completata.'
      );
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleSyncToGoogleDrive = async (stateOverride?: ProjectState) => {
    setIsSyncingDrive(true);
    setDriveError(null);
    setDriveFeedback(null);
    try {
      let token = getGoogleWorkspaceAccessToken();
      if (!token) {
        const resAuth = await requestGoogleWorkspaceOAuthToken();
        token = resAuth.accessToken;
        setHasGoogleToken(true);
      }

      const current = stateOverride ?? stateRef.current;
      if (!bookId) throw new Error('Apri un libro prima di sincronizzare Google Drive.');
      const motif = manualCoverMotif ?? deriveCoverMotifFromState(current);
      const coverPngBase64 = await renderHighResBookCoverPngBase64({
        authorName: current.registry.authorName,
        title: current.registry.bookWorkingTitle,
        subtitle: current.registry.bookSubtitle,
        tagline: current.registry.coverTagline,
        coverTheme: current.registry.coverTheme,
        coverMotif: motif,
        artworkDataUrl: resolveCoverArtworkDataUrl(coverAsset),
      });

      const res = await fetchWithFirebaseIdToken('/api/google-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'sync_book',
          bookId,
          coverPngBase64,
        }),
      });
      const data = (await res.json()) as {
        folderId?: string;
        folderName?: string;
        folderUrl?: string;
        docFile?: LinkedGoogleDriveInfo['docFile'];
        pdfFile?: LinkedGoogleDriveInfo['pdfFile'];
        coverFile?: LinkedGoogleDriveInfo['coverFile'];
        txtFile?: LinkedGoogleDriveInfo['txtFile'];
        error?: string;
        needsAuth?: boolean;
      };

      if (!res.ok || data.error || !data.folderId) {
        if (res.status === 401 || data.needsAuth) {
          clearGoogleWorkspaceAccessToken();
          setHasGoogleToken(false);
        }
        setDriveError(
          data.error || 'Impossibile completare il salvataggio su Google Drive.'
        );
        return;
      }

      const info: LinkedGoogleDriveInfo = {
        folderId: data.folderId,
        folderName: data.folderName || getDisplayBookTitle(current.registry.bookWorkingTitle),
        folderUrl: data.folderUrl || `https://drive.google.com/drive/folders/${data.folderId}`,
        lastSyncedAt: new Date().toISOString(),
        docFile: data.docFile,
        pdfFile: data.pdfFile,
        coverFile: data.coverFile,
        txtFile: data.txtFile,
      };
      setLinkedDriveFolder(info);
      setDriveFeedback(
        `Fatto! Tutto salvato su Google Drive nella cartella «${info.folderName}» (Google Doc${
          info.pdfFile ? ', PDF pronto stampa Amazon KDP' : ''
        }${info.coverFile ? ', Copertina PNG' : ''} e testo completo).`
      );
    } catch (err) {
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio su Google Drive.'
      );
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleApplyAgentProposals = async (
    response: BookAgentResponse,
    options: {
      applySources: boolean;
      applyChapters: boolean;
      applyRegistry: boolean;
      selectedCoverProposal: CoverProposal | null;
      syncNotebookLm: boolean;
      syncGoogleDrive: boolean;
    }
  ) => {
    const current = stateRef.current;
    const { nextState, changedChapterIds } = mergeAgentProposalsIntoState(
      current,
      response.proposals,
      {
        applySources: options.applySources,
        applyChapters: options.applyChapters,
        applyRegistry: options.applyRegistry,
        selectedCoverProposal: options.selectedCoverProposal,
      }
    );

    if (options.selectedCoverProposal?.coverMotif) {
      setManualCoverMotif(options.selectedCoverProposal.coverMotif);
    }
    if (response.proposals.coverProposals.length > 0) {
      setCoverProposals(response.proposals.coverProposals);
    }
    if (response.proposals.toneAudit) {
      setToneCheckResult(response.proposals.toneAudit);
    }
    if (changedChapterIds.length > 0) {
      setSelectedChapterId(changedChapterIds[0]);
    }

    stateRef.current = nextState;
    setProjectState(nextState);
    setErrorMessage(null);

    await syncEngineChangesToCloud(current, nextState, []);

    if (options.syncNotebookLm) {
      await handleSyncToNotebookLm(undefined, nextState);
    }
    if (options.syncGoogleDrive) {
      await handleSyncToGoogleDrive(nextState);
    }
  };

  const handleAddCollaborator = async (email: string) => {
    if (!firebaseUser || !bookId || !isBookOwner) return;
    const existing = projectState.registry.collaboratorEmails;
    if (existing.includes(email) || existing.length >= 5) return;
    const next: ProjectState = {
      ...projectState,
      registry: {
        ...projectState.registry,
        collaboratorEmails: [...existing, email],
      },
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    await syncBookMetadataToFirestore(bookId, next, true);
    setSyncFeedback(`Aggiunto ${email}: ora può vedere e aiutare sul tuo libro dal suo computer.`);
  };

  const handleRemoveCollaborator = async (email: string) => {
    if (!firebaseUser || !bookId || !isBookOwner) return;
    const next: ProjectState = {
      ...projectState,
      registry: {
        ...projectState.registry,
        collaboratorEmails: projectState.registry.collaboratorEmails.filter(
          (item) => item !== email
        ),
      },
      lastUpdatedAt: new Date().toISOString(),
    };
    setProjectState(next);
    await syncBookMetadataToFirestore(bookId, next, true);
  };

  const handleConfirmReset = () => {
    stopCurrentAudio();
    const fresh = createInitialProjectState();
    setProjectState(fresh);
    setCoverProposals([]);
    setManualCoverMotif(null);
    setCoverAsset(null);
    setArtworkError(null);
    setStudioReport(null);
    setStudioError(null);
    if (activeAssetKey) {
      void clearCoverAssetForBook(activeAssetKey);
    }
    setLinkedNotebook(null);
    setNotebookLmFeedback(null);
    setNotebookLmError(null);
    setLinkedDriveFolder(null);
    setDriveFeedback(null);
    setDriveError(null);
    if (typeof window !== 'undefined' && firebaseUser) {
      try {
        window.localStorage.removeItem(`${MOTIF_STORAGE_KEY}:${firebaseUser.uid}`);
        window.localStorage.removeItem(`${NOTEBOOKLM_LINK_KEY}:${firebaseUser.uid}`);
        window.localStorage.removeItem(`${GDRIVE_LINK_KEY}:${firebaseUser.uid}`);
      } catch {
        // Ignora
      }
    }
    setOverviewAudioSrc(null);
    setOverviewTurns([]);
    setToneCheckResult(null);
    setToneCheckError(null);
    setErrorMessage(null);
    setSelectedChapterId(null);
    setStudyQuestions([]);
    setIsResetModalOpen(false);
    selectTab('talk');
    if (firebaseUser && bookId) {
      void resetBookInFirestore(bookId, firebaseUser, fresh, isBookOwner);
    }
  };

  const hasAuthoredContentForGoogleArchive = Boolean(
    projectState.registry.bookConcept.trim() ||
    projectState.registry.bookMeaning.trim() ||
    projectState.ideas.length > 0 ||
    projectState.chapters.some((chapter) => chapter.content.trim()) ||
    projectState.messages.some((message) => message.role === 'user')
  );

  useEffect(() => {
    if (
      !firebaseUser ||
      !bookId ||
      !isBookOwner ||
      !isBookDataReady ||
      !projectState.registry.onboardingCompleted ||
      !hasAuthoredContentForGoogleArchive ||
      !hasGoogleToken
    ) {
      return;
    }

    const accessToken = getGoogleWorkspaceAccessToken();
    if (!accessToken) return;

    const runId = ++googleProvisionRunRef.current;
    let cancelled = false;
    void (async () => {
      setIsSyncingDrive(true);
      setIsSyncingNotebookLm(true);
      setDriveError(null);
      setNotebookLmError(null);

      const [notebookResult, driveResult] = await Promise.allSettled([
        fetchWithFirebaseIdToken('/api/notebooklm-mcp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ action: 'ensure_notebook', bookId }),
        }),
        fetchWithFirebaseIdToken('/api/google-drive', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ action: 'ensure_folder', bookId }),
        }),
      ]);

      if (cancelled) return;

      if (notebookResult.status === 'fulfilled') {
        const response = notebookResult.value;
        const data = (await response.json()) as {
          notebookName?: string;
          displayName?: string;
          notebookUrl?: string;
          totalSourcesCount?: number;
          error?: string;
          needsAuth?: boolean;
        };

        if (response.ok && data.notebookName) {
          const info: LinkedNotebookLmInfo = {
            notebookName: data.notebookName,
            displayName:
              data.displayName ||
              getDisplayBookTitle(projectState.registry.bookWorkingTitle),
            notebookUrl: data.notebookUrl || 'https://notebooklm.google.com',
            lastSyncedAt: new Date().toISOString(),
            totalSourcesCount: data.totalSourcesCount ?? 0,
          };
          setLinkedNotebook(info);
          setNotebookLmFeedback(
            'Il taccuino personale è pronto. I capitoli e i ricordi verranno inviati solo quando confermi la sincronizzazione.'
          );
          await fetchNotebookListWithToken(accessToken);
        } else {
          if (response.status === 401 || data.needsAuth) {
            clearGoogleWorkspaceAccessToken();
            setHasGoogleToken(false);
          }
          setNotebookLmError(
            data.error || 'Non riesco a preparare il taccuino Google NotebookLM.'
          );
        }
      } else {
        setNotebookLmError('Non riesco a raggiungere Google NotebookLM in questo momento.');
      }

      if (cancelled) return;

      if (driveResult.status === 'fulfilled') {
        const response = driveResult.value;
        const data = (await response.json()) as {
          folder?: { id: string; name: string; url: string } | null;
          error?: string;
          needsAuth?: boolean;
        };

        if (response.ok && data.folder?.id) {
          setLinkedDriveFolder((previous) => ({
            ...(previous ?? { lastSyncedAt: new Date().toISOString() }),
            folderId: data.folder!.id,
            folderName: data.folder!.name,
            folderUrl: data.folder!.url,
          }));
          setDriveFeedback(
            'La cartella privata del libro è pronta su Google Drive. I file verranno salvati quando scegli di farlo.'
          );
        } else {
          if (response.status === 401 || data.needsAuth) {
            clearGoogleWorkspaceAccessToken();
            setHasGoogleToken(false);
          }
          setDriveError(data.error || 'Non riesco a preparare la cartella Google Drive.');
        }
      } else {
        setDriveError('Non riesco a raggiungere Google Drive in questo momento.');
      }
    })()
      .catch(() => {
        if (!cancelled) {
          setNotebookLmError('Preparazione dei servizi Google non completata. Riprova dalla sezione di salvataggio.');
          setDriveError('Preparazione dei servizi Google non completata. Riprova dalla sezione di salvataggio.');
        }
      })
      .finally(() => {
        if (googleProvisionRunRef.current === runId) {
          setIsSyncingDrive(false);
          setIsSyncingNotebookLm(false);
        }
      });

    return () => {
      cancelled = true;
      if (googleProvisionRunRef.current === runId) {
        googleProvisionRunRef.current += 1;
        setIsSyncingDrive(false);
        setIsSyncingNotebookLm(false);
      }
    };
  }, [
    firebaseUser,
    bookId,
    isBookOwner,
    isBookDataReady,
    projectState.registry.onboardingCompleted,
    projectState.registry.bookWorkingTitle,
    hasAuthoredContentForGoogleArchive,
    hasGoogleToken,
  ]);

  const activeMotif =
    manualCoverMotif ??
    projectState.registry.coverMotif ??
    deriveCoverMotifFromState(projectState);
  const chaptersCount = projectState.chapters.length;

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#FAF9F5] px-4 text-[#141413]">
        <div className="flex items-center gap-3 rounded-xl border border-[#767066] bg-white px-6 py-4">
          <BrandSpikeMark size={22} className="text-[#7E3A1B]" />
          <span className="font-serif text-lg font-normal tracking-[-0.02em] text-[#141413]">
            Apertura de Il Mio Libro...
          </span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LoginView
        isAuthBusy={isSyncingAuth}
        externalError={syncError}
        onSignInWithEmail={handleSignInEmail}
        onRegisterWithEmail={handleRegisterEmail}
        onSendPasswordReset={handleSendPasswordReset}
        onSignInWithGoogle={handleSignInGoogle}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAF9F5] pb-[calc(72px+env(safe-area-inset-bottom))] text-[#141413] md:pb-12">
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[#1E3A8A] focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
      >
        Salta al contenuto
      </a>
      {showFirstBookOnboarding && isBookDataReady && isBookOwner && bookId && (
        <FirstBookOnboarding
          initialState={projectState}
          accountDisplayName={firebaseUser?.displayName}
          googleWorkspaceAuthorized={hasGoogleToken}
          isSubmitting={isSavingFirstBookOnboarding}
          onComplete={handleCompleteFirstBookOnboarding}
          onSkip={handleSkipFirstBookOnboarding}
        />
      )}
      {/* Barra superiore semplice e ariosa */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#767066] bg-[#FAF9F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[58px] max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 md:h-[64px]">
          <button
            type="button"
            onClick={() => selectTab('talk')}
            className="flex min-w-0 max-w-[200px] shrink-0 items-center gap-2.5 text-left transition-opacity hover:opacity-80 sm:max-w-[260px]"
          >
            <BrandSpikeMark size={22} className="text-[#7E3A1B]" />
            <span className="truncate whitespace-nowrap font-serif text-[20px] font-normal tracking-[-0.02em] text-[#141413] md:text-[22px]">
              {getDisplayBookTitle(projectState.registry.bookWorkingTitle)}
            </span>
          </button>

          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#4E4B45]"
          >
            <button
              type="button"
              onClick={() => selectTab('talk')}
              aria-current={activeTab === 'talk' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'talk'
                  ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                  : 'hover:text-[#141413]'
              }`}
            >
              Racconta
            </button>
            <button
              type="button"
              onClick={() => selectTab('ideas')}
              aria-current={activeTab === 'ideas' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'ideas'
                  ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                  : 'hover:text-[#141413]'
              }`}
            >
              Appunti &amp; Scopo {projectState.ideas.length > 0 ? `(${projectState.ideas.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => selectTab('book')}
              aria-current={activeTab === 'book' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'book'
                  ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                  : 'hover:text-[#141413]'
              }`}
            >
              Il Mio Libro {chaptersCount > 0 ? `(${chaptersCount})` : ''}
            </button>
            {projectState.registry.workType === 'fumetto' && (
              <button
                type="button"
                onClick={() => selectTab('comic')}
                aria-current={activeTab === 'comic' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'comic'
                    ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                    : 'hover:text-[#141413]'
                }`}
              >
                Studio fumetto {projectState.pages.length > 0 ? `(${projectState.pages.length})` : ''}
              </button>
            )}
            <button
              type="button"
              onClick={() => selectTab('save')}
              aria-current={activeTab === 'save' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'save'
                  ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                  : 'hover:text-[#141413]'
              }`}
            >
              Stampa e Salva
            </button>
            <button
              type="button"
              onClick={() => selectTab('console')}
              aria-current={activeTab === 'console' ? 'page' : undefined}
              className={`relative inline-flex min-h-[44px] items-center py-2 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'console'
                  ? 'text-[#141413] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#7E3A1B]'
                  : 'hover:text-[#141413]'
              }`}
            >
              Aiuto automatico
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setLargeTextMode((prev) => !prev)}
              aria-pressed={largeTextMode}
              title="Ingrandisci i caratteri"
              className={`inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                largeTextMode
                  ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                  : 'border-[#767066] bg-[#FFFFFF] text-[#141413] hover:bg-[#EFE9DE]'
              }`}
            >
              <TypeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Testo +</span>
            </button>

            <button
              type="button"
              onClick={() => setIsBookAgentOpen(true)}
              aria-label="Apri Assistente completo del libro"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7E3A1B] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#6E3418] sm:px-4 sm:text-[14px]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Assistente</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Esci dall'account"
              className="hidden h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#4E4B45] transition-colors hover:bg-[#EFE9DE] hover:text-[#141413] lg:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Esci</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenuto principale */}
      <main id="contenuto" tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'talk' && (
            <motion.div
              key="talk"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="mx-auto max-w-3xl"
            >
              <TalkAndCollectView
                authorName={projectState.registry.authorName}
                bookTitle={projectState.registry.bookWorkingTitle}
                projectFormat={projectState.registry.projectFormat}
                dailyWritingFrequency={projectState.registry.dailyWritingFrequency}
                onboardingCompleted={projectState.registry.onboardingCompleted}
                messages={projectState.messages}
                chapters={projectState.chapters}
                ideasCount={projectState.ideas.length}
                isLoading={isLoading}
                isBuildingFullBook={isBuildingFullBook}
                errorMessage={errorMessage}
                autoReadReplies={autoReadReplies}
                speakingMessageId={speakingItemId}
                onToggleAutoRead={() => {
                  const nextVal = !autoReadReplies;
                  if (nextVal) unlockAudioForMobileGesture();
                  setAutoReadReplies(nextVal);
                }}
                onSpeakText={(t, id) => void handleSpeakText(t, id)}
                onSendMessage={handleSendMessage}
                onDeleteMessage={(id) => void handleDeleteMessage(id)}
                onClearMessages={() => void handleClearMessages()}
                onBuildFullBook={handleBuildFullBook}
                onOpenOnboarding={() => setIsFirstBookOnboardingOpen(true)}
                onOpenChapter={(chId) => {
                  if (chId) setSelectedChapterId(chId);
                  setBookSubTab('chapters');
                  selectTab('book');
                }}
                onOpenNewChapterBuilder={() => {
                  setBookSubTab('chapters');
                  setIsNewChapterBuilderOpen(true);
                  selectTab('book');
                }}
                onOpenFileImport={openFileImportView}
                onOpenPhotoMemory={() => setIsPhotoMemoryOpen(true)}
                onOpenBookAgent={() => setIsBookAgentOpen(true)}
                onOpenIdeas={() => selectTab('ideas')}
                handsFreeMode={handsFreeMode}
                onToggleHandsFree={() => {
                  const next = !handsFreeMode;
                  if (next) {
                    unlockAudioForMobileGesture();
                    setAutoReadReplies(true);
                    setHandsFreeListenTick((n) => n + 1);
                  }
                  setHandsFreeMode(next);
                }}
                handsFreeListeningTrigger={handsFreeListenTick}
                largeTextMode={largeTextMode}
              />
            </motion.div>
          )}

          {activeTab === 'ideas' && (
            <motion.div
              key="ideas"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="mx-auto max-w-4xl"
            >
              <IdeaCaptureView
                ideas={projectState.ideas}
                registry={projectState.registry}
                isLoading={isLoading || isCreatingChapter}
                errorMessage={errorMessage}
                assistantFeedback={ideaFeedback}
                onSaveIdea={handleSaveIdea}
                onUpdateIdea={handleUpdateIdea}
                onDeleteIdea={(id) => void handleDeleteIdea(id)}
                onTurnIntoChapter={handleTurnIdeaIntoChapter}
                onBuildChapterFromIdeas={handleBuildChapterFromIdeas}
                onUpdateBookPurpose={handleUpdateBookPurpose}
                onOpenPhotoMemory={() => setIsPhotoMemoryOpen(true)}
                largeTextMode={largeTextMode}
                importPanel={
                  <DocumentImportPanel
                    projectState={projectState}
                    largeTextMode={largeTextMode}
                    speakingItemId={speakingItemId}
                    autoReadReplies={autoReadReplies}
                    isSyncingNotebookLm={isSyncingNotebookLm}
                    onSpeakText={(t, id) => void handleSpeakText(t, id)}
                    onApplyImportedResult={handleApplyImportedResult}
                  />
                }
              />
            </motion.div>
          )}

          {activeTab === 'book' && (
            <motion.div
              key="book"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <BookPreviewView
                authorName={projectState.registry.authorName}
                bookTitle={projectState.registry.bookWorkingTitle}
                bookSubtitle={projectState.registry.bookSubtitle}
                coverTagline={projectState.registry.coverTagline}
                coverTheme={projectState.registry.coverTheme}
                coverMotif={activeMotif}
                defaultBackBlurb={buildKdpPublishingMetadata(projectState).description}
                coverProposals={coverProposals}
                coverAsset={coverAsset}
                chapters={projectState.chapters}
                ideas={projectState.ideas}
                activeSubTab={bookSubTab}
                selectedChapterId={selectedChapterId}
                isNewChapterBuilderOpen={isNewChapterBuilderOpen}
                studyQuestions={studyQuestions}
                studioReport={studioReport}
                isGeneratingStudio={isGeneratingStudio}
                studioError={studioError}
                isGeneratingCovers={isGeneratingCovers}
                isGeneratingArtwork={isGeneratingArtwork}
                artworkError={artworkError}
                isRevisingChapter={isRevisingChapter}
                isBuildingFullBook={isBuildingFullBook}
                isCreatingChapter={isCreatingChapter}
                isGeneratingOverviewAudio={isGeneratingOverviewAudio}
                overviewAudioSrc={overviewAudioSrc}
                overviewTurns={overviewTurns}
                overviewAudioError={overviewAudioError}
                errorMessage={errorMessage}
                speakingItemId={speakingItemId}
                linkedNotebookUrl={linkedNotebook?.notebookUrl ?? null}
                onChangeSubTab={setBookSubTab}
                onSelectChapter={setSelectedChapterId}
                onToggleNewChapterBuilder={setIsNewChapterBuilderOpen}
                onChangeCoverFields={handleChangeCoverFields}
                onRequestCoverProposals={() => void handleRequestCoverProposals()}
                onApplyCoverProposal={handleApplyCoverProposal}
                onGenerateArtwork={handleGenerateCoverArtwork}
                onUploadCustomCoverImage={handleUploadCustomCoverImage}
                onUpdateBackCoverBlurb={handleUpdateBackCoverBlurb}
                onClearArtwork={handleClearArtwork}
                onGenerateStudioReport={handleGenerateStudioReport}
                onAnswerStudioQuestion={handleAnswerStudioQuestion}
                onApproveChapter={(id) => void handleApproveChapter(id)}
                onUnlockChapter={(id) => void handleUnlockChapter(id)}
                onUpdateChapterManual={handleUpdateChapterManual}
                onDeleteChapter={handleDeleteChapter}
                onMoveChapter={handleMoveChapter}
                onCreateChapterWithAI={handleCreateChapterWithAI}
                onCreateManualChapter={handleCreateManualChapter}
                onRequestChapterRevision={handleRequestChapterRevision}
                onBuildFullBook={handleBuildFullBook}
                onGenerateOverviewAudio={handleGenerateOverviewAudio}
                onSpeakText={(t, id) => void handleSpeakText(t, id)}
                onGoToTalk={() => selectTab('talk')}
                chapterPhotos={chapterPhotos}
                onOpenPhotoForChapter={(chId) => {
                  setPhotoDefaultChapterId(chId);
                  setIsPhotoMemoryOpen(true);
                }}
                onDeleteChapterPhoto={handleDeleteChapterPhoto}
                largeTextMode={largeTextMode}
              />
            </motion.div>
          )}

          {activeTab === 'comic' && projectState.registry.workType === 'fumetto' && (
            <motion.div
              key="comic"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <ComicStudioView
                state={projectState}
                ownerId={firebaseUser?.uid ?? ''}
                onSavePage={handleSaveComicPage}
                onDeletePage={handleDeleteComicPage}
                onCreateEpisode={handleCreateComicEpisode}
              />
            </motion.div>
          )}

          {activeTab === 'console' && (
            <motion.div
              key="console"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <BackofficeConsole
                projectState={projectState}
                coverReady={coverAsset !== null}
                driveLinked={linkedDriveFolder !== null}
                notebookLinked={linkedNotebook !== null}
                onGoTalk={() => selectTab('talk')}
                onGoIdeas={() => selectTab('ideas')}
                onGoBook={(subTab) => {
                  setBookSubTab(subTab);
                  selectTab('book');
                }}
                onGoComic={() => selectTab('comic')}
                onGoSave={() => selectTab('save')}
                onOpenAgent={() => setIsBookAgentOpen(true)}
                onOpenPhoto={() => setIsPhotoMemoryOpen(true)}
                onOpenExport={() => setIsExportOpen(true)}
              />
            </motion.div>
          )}

          {activeTab === 'save' && (
            <motion.div
              key="save"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="mx-auto max-w-4xl"
            >
              <SaveAndSyncView
                key={projectState.id}
                projectState={projectState}
                coverDataUrl={resolveCoverArtworkDataUrl(coverAsset)}
                userEmail={firebaseUser?.email ?? null}
                isOwner={isBookOwner}
                isSyncingAuth={isSyncingAuth}
                syncFeedback={syncFeedback}
                syncError={syncError}
                hasGoogleToken={hasGoogleToken}
                linkedDriveFolder={linkedDriveFolder}
                isSyncingDrive={isSyncingDrive}
                driveFeedback={driveFeedback}
                driveError={driveError}
                linkedNotebook={linkedNotebook}
                notebookList={notebookList}
                isSyncingNotebookLm={isSyncingNotebookLm}
                notebookLmFeedback={notebookLmFeedback}
                notebookLmError={notebookLmError}
                toneCheckResult={toneCheckResult}
                isCheckingTone={isCheckingTone}
                toneCheckError={toneCheckError}
                onSignInGoogle={handleSignInGoogle}
                onSignOut={handleSignOut}
                onConnectGoogleDrive={handleConnectGoogleDrive}
                onSyncToGoogleDrive={async () => {
                  await handleSyncToGoogleDrive();
                }}
                onConnectNotebookLm={handleConnectNotebookLm}
                onSyncToNotebookLm={async (selectedNotebookName) => {
                  await handleSyncToNotebookLm(selectedNotebookName);
                }}
                onRefreshNotebooks={() => {
                  const tok = getGoogleWorkspaceAccessToken();
                  if (tok) void fetchNotebookListWithToken(tok);
                }}
                onAddCollaborator={handleAddCollaborator}
                onRemoveCollaborator={handleRemoveCollaborator}
                onCheckTone={handleCheckTone}
                onDeleteIdea={(id) => void handleDeleteIdea(id)}
                onRequestReset={() => setIsResetModalOpen(true)}
                onOpenFileImport={openFileImportView}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* 4 schede pulite in basso per smartphone */}
      <nav
        aria-label="Schede principali smartphone"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#767066] bg-[#FAF9F5]/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div
          className={`mx-auto grid min-h-[60px] max-w-lg ${
            projectState.registry.workType === 'fumetto' ? 'grid-cols-6' : 'grid-cols-5'
          }`}
        >
          <button
            type="button"
            onClick={() => selectTab('talk')}
            aria-current={activeTab === 'talk' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'talk'
                ? 'bg-[#EFE9DE] text-[#141413]'
                : 'text-[#4E4B45]'
            }`}
          >
            <MessageSquareText
              className={`h-5 w-5 shrink-0 ${activeTab === 'talk' ? 'text-[#7E3A1B]' : ''}`}
              aria-hidden="true"
            />
            <span>Racconta</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('ideas')}
            aria-current={activeTab === 'ideas' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'ideas'
                ? 'bg-[#EFE9DE] text-[#141413]'
                : 'text-[#4E4B45]'
            }`}
          >
            <Lightbulb
              className={`h-5 w-5 shrink-0 ${activeTab === 'ideas' ? 'text-[#7E3A1B]' : ''}`}
              aria-hidden="true"
            />
            <span>Appunti</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('book')}
            aria-current={activeTab === 'book' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'book'
                ? 'bg-[#EFE9DE] text-[#141413]'
                : 'text-[#4E4B45]'
            }`}
          >
            <BookOpen
              className={`h-5 w-5 shrink-0 ${activeTab === 'book' ? 'text-[#7E3A1B]' : ''}`}
              aria-hidden="true"
            />
            <span>
              Libro{chaptersCount > 0 ? ` (${chaptersCount})` : ''}
            </span>
          </button>

          {projectState.registry.workType === 'fumetto' && (
            <button
              type="button"
              onClick={() => selectTab('comic')}
              aria-current={activeTab === 'comic' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                activeTab === 'comic'
                  ? 'bg-[#EFE9DE] text-[#141413]'
                  : 'text-[#4E4B45]'
              }`}
            >
              <BookImage
                className={`h-5 w-5 shrink-0 ${activeTab === 'comic' ? 'text-[#7E3A1B]' : ''}`}
                aria-hidden="true"
              />
              <span>
                Tavole{projectState.pages.length > 0 ? ` (${projectState.pages.length})` : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => selectTab('save')}
            aria-current={activeTab === 'save' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'save'
                ? 'bg-[#EFE9DE] text-[#141413]'
                : 'text-[#4E4B45]'
            }`}
          >
            <Download
              className={`h-5 w-5 shrink-0 ${activeTab === 'save' ? 'text-[#7E3A1B]' : ''}`}
              aria-hidden="true"
            />
            <span>Stampa</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('console')}
            aria-current={activeTab === 'console' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'console'
                ? 'bg-[#EFE9DE] text-[#141413]'
                : 'text-[#4E4B45]'
            }`}
          >
            <Sparkles
              className={`h-5 w-5 shrink-0 ${activeTab === 'console' ? 'text-[#7E3A1B]' : ''}`}
              aria-hidden="true"
            />
            <span>Aiuto</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        projectState={projectState}
        coverDataUrl={resolveCoverArtworkDataUrl(coverAsset)}
      />

      <PhotoMemoryModal
        isOpen={isPhotoMemoryOpen}
        bookTitle={getDisplayBookTitle(projectState.registry.bookWorkingTitle)}
        chapters={projectState.chapters}
        defaultChapterId={photoDefaultChapterId}
        onClose={() => {
          setIsPhotoMemoryOpen(false);
          setPhotoDefaultChapterId(null);
        }}
        onSaveMemory={handleSavePhotoMemory}
        onSpeakText={(t, id) => void handleSpeakText(t, id)}
        speakingItemId={speakingItemId}
        largeTextMode={largeTextMode}
      />

      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#767066] bg-[#FAF9F5] p-6">
            <h2
              id="reset-dialog-title"
              className="font-serif text-[26px] font-normal tracking-[-0.02em] text-[#141413]"
            >
              Vuoi iniziare un progetto nuovo?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#3D3D3A]">
              Questa azione riporterà l’intervista all’inizio su questo dispositivo. Ti consigliamo di scaricare prima una copia nella scheda{' '}
              <strong className="font-medium text-[#141413]">Stampa e Salva</strong>.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FAF9F5] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
              >
                Annulla, conserva tutto
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="min-h-[44px] rounded-lg bg-[#8F2D2D] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F2D2D]"
              >
                Sì, ricomincia da zero
              </button>
            </div>
          </div>
        </div>
      )}
      {isBookAgentOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[#141413]/50 p-3 backdrop-blur-[2px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Assistente Completo del Libro"
        >
          <div className="mx-auto max-w-3xl space-y-3 pb-10">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsBookAgentOpen(false)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Chiudi</span>
              </button>
            </div>
            <BookAgentPanel
              projectState={projectState}
              largeTextMode={largeTextMode}
              speakingItemId={speakingItemId}
              autoReadReplies={autoReadReplies}
              hasGoogleToken={hasGoogleToken}
              linkedNotebookName={linkedNotebook?.notebookName}
              googleAccessTokenProvider={getGoogleWorkspaceAccessToken}
              onSpeakText={(t, id) => void handleSpeakText(t, id)}
              onOpenFileImport={() => {
                setIsBookAgentOpen(false);
                openFileImportView();
              }}
              onApplyAgentProposals={handleApplyAgentProposals}
            />
          </div>
        </div>
      )}
    </div>
  );
}
