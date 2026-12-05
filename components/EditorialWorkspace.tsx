'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Cloud,
  Download,
  Lightbulb,
  MessageSquareText,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  applyEditorialEngineOutput,
  completeCurrentPhaseAndAdvance,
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
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
  type EditorialEngineOutput,
  type IdeaCategory,
  type IdeaNote,
  type InterviewPhaseId,
  type ProjectState,
  type ToneCheckResult,
} from '@/lib/editorial';
import {
  appendMessageToFirestore,
  auth,
  clearGoogleWorkspaceAccessToken,
  clearMessagesInFirestore,
  db,
  deleteChapterFromFirestore,
  deleteMessageFromFirestore,
  deleteSourceFromFirestore,
  findOrCreateBookForUser,
  getGoogleWorkspaceAccessToken,
  mapBookDocToProjectState,
  requestGoogleWorkspaceOAuthToken,
  resetBookInFirestore,
  signInWithGoogleForSync,
  signOutFromSync,
  syncBookMetadataToFirestore,
  testConnection,
  timestampToIso,
  upsertChapterToFirestore,
  upsertSourceToFirestore,
  type BookProjectDocData,
} from '@/lib/firebase';
import { generateBookCoverPngBase64 } from '@/lib/coverCanvas';
import { type LinkedGoogleDriveInfo } from '@/lib/googleDrive';
import { type NotebookLmNotebookSummary } from '@/lib/notebooklmMcp';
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
import PhaseProgressBar from './PhaseProgressBar';
import TalkAndCollectView from './TalkAndCollectView';
import IdeaCaptureView from './IdeaCaptureView';
import DocumentImportPanel from './DocumentImportPanel';
import BookAgentPanel from './BookAgentPanel';
import BookPreviewView, {
  type AudioOverviewTurn,
  type BookSubTab,
} from './BookPreviewView';
import SaveAndSyncView, { type LinkedNotebookLmInfo } from './SaveAndSyncView';
import ProjectRegistryPanel from './ProjectRegistryPanel';
import ExportModal from './ExportModal';
import PWAInstallButton from './PWAInstallButton';
import OfflineIndicator from './OfflineIndicator';

type MainTab = 'talk' | 'ideas' | 'book' | 'save';

const STORAGE_KEY = 'enrico_caputo_laboratorio_editoriale_v1';
const MOTIF_STORAGE_KEY = 'enrico_caputo_cover_motif_v1';
const NOTEBOOKLM_LINK_KEY = 'enrico_caputo_notebooklm_link_v1';
const GDRIVE_LINK_KEY = 'enrico_caputo_gdrive_link_v1';
const AUTO_READ_STORAGE_KEY = 'enrico_caputo_auto_read_v1';
const LARGE_TEXT_STORAGE_KEY = 'enrico_caputo_large_text_v1';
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

  const [autoReadReplies, setAutoReadReplies] = useState(true);
  const [largeTextMode, setLargeTextMode] = useState(true);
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

  // Firebase Auth + Firestore Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [bookId, setBookId] = useState<string | null>(null);
  const [isBookOwner, setIsBookOwner] = useState(false);
  const [isSyncingAuth, setIsSyncingAuth] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Google Workspace Sync state (OAuth access token stays strictly in memory)
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [linkedNotebook, setLinkedNotebook] = useState<LinkedNotebookLmInfo | null>(null);
  const [notebookList, setNotebookList] = useState<NotebookLmNotebookSummary[]>([]);
  const [isSyncingNotebookLm, setIsSyncingNotebookLm] = useState(false);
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
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<ProjectState>;
          setProjectState(migrateProjectState(parsed));
        }
        const savedMotif = window.localStorage.getItem(MOTIF_STORAGE_KEY) as CoverMotif | null;
        if (savedMotif) {
          setManualCoverMotif(savedMotif);
        }
        const savedNotebookRaw = window.localStorage.getItem(NOTEBOOKLM_LINK_KEY);
        if (savedNotebookRaw) {
          const parsedNotebook = JSON.parse(savedNotebookRaw) as LinkedNotebookLmInfo;
          if (parsedNotebook?.notebookName) {
            setLinkedNotebook(parsedNotebook);
          }
        }
        const savedDriveRaw = window.localStorage.getItem(GDRIVE_LINK_KEY);
        if (savedDriveRaw) {
          const parsedDrive = JSON.parse(savedDriveRaw) as LinkedGoogleDriveInfo;
          if (parsedDrive?.folderId) {
            setLinkedDriveFolder(parsedDrive);
          }
        }
        const savedAutoRead = window.localStorage.getItem(AUTO_READ_STORAGE_KEY);
        if (savedAutoRead === '0' || savedAutoRead === 'false') {
          setAutoReadReplies(false);
        }
        const savedLargeText = window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY);
        if (savedLargeText === '0' || savedLargeText === 'false') {
          setLargeTextMode(false);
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
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projectState));
    } catch {
      // Ignora errori quota localStorage
    }
  }, [projectState, hydrated]);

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
    if (!hydrated || !manualCoverMotif) return;
    try {
      window.localStorage.setItem(MOTIF_STORAGE_KEY, manualCoverMotif);
    } catch {
      // Ignora
    }
  }, [manualCoverMotif, hydrated]);

  useEffect(() => {
    if (!hydrated || !linkedNotebook) return;
    try {
      window.localStorage.setItem(NOTEBOOKLM_LINK_KEY, JSON.stringify(linkedNotebook));
    } catch {
      // Ignora
    }
  }, [linkedNotebook, hydrated]);

  useEffect(() => {
    if (!hydrated || !linkedDriveFolder) return;
    try {
      window.localStorage.setItem(GDRIVE_LINK_KEY, JSON.stringify(linkedDriveFolder));
    } catch {
      // Ignora
    }
  }, [linkedDriveFolder, hydrated]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        clearGoogleWorkspaceAccessToken();
        setHasGoogleToken(false);
        setNotebookList([]);
        setBookId(null);
        setIsBookOwner(false);
        return;
      }
      setHasGoogleToken(Boolean(getGoogleWorkspaceAccessToken()));

      try {
        setIsSyncingAuth(true);
        setSyncError(null);
        const found = await findOrCreateBookForUser(user, stateRef.current);
        setBookId(found.bookId);
        setIsBookOwner(found.isOwner);
        setSyncFeedback(
          found.isOwner
            ? 'Collegamento attivo: ogni parola e capitolo si salvano in automatico.'
            : `Collegato al libro condiviso di ${found.ownerEmail}.`
        );
      } catch (err) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Impossibile collegare il salvataggio online in questo momento.'
        );
      } finally {
        setIsSyncingAuth(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore sync listeners
  useEffect(() => {
    if (!firebaseUser || !bookId) return;

    let latestBookDoc: BookProjectDocData | null = null;
    let latestChapters: BookChapter[] = [];
    let latestIdeas: IdeaNote[] = [];
    let latestMessages: ChatMessage[] = [];
    let hasChaptersSnap = false;
    let hasIdeasSnap = false;
    let hasMessagesSnap = false;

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
          prev
        )
      );
    };

    const unsubBook = onSnapshot(doc(db, 'books', bookId), (snap) => {
      if (!snap.exists()) return;
      latestBookDoc = snap.data() as BookProjectDocData;
      applySnapshotMerge();
    });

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
      }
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
      }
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
      }
    );

    return () => {
      unsubBook();
      unsubChapters();
      unsubSources();
      unsubMessages();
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
          const res = await fetch('/api/speak', {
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
      const res = await fetch('/api/editorial-engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          userMessage,
          currentPhase: activeState.currentPhase,
          targetChapterId: options?.targetChapterId,
          selectedSourceIds: options?.selectedSourceIds,
          messages: activeState.messages,
          projectState: activeState,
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

  const handleRequestPhaseSummary = async () => {
    if (autoReadReplies) {
      unlockAudioForMobileGesture();
    }
    const phase = getPhaseDefinition(projectState.currentPhase);
    setIsLoading(true);
    setErrorMessage(null);
    const output = await callEditorialEngine(
      'phase_summary',
      `L'autore chiede il riepilogo della Fase ${phase.id}: ${phase.title}.`
    );
    setIsLoading(false);
    if (!output) return;

    const summaryMsg: ChatMessage = {
      id: `summary-${Date.now()}`,
      role: 'assistant',
      content: output.reply,
      createdAt: new Date().toISOString(),
      phaseId: projectState.currentPhase,
      isPhaseSummary: true,
    };

    const merged = applyEditorialEngineOutput(
      {
        ...projectState,
        messages: [...projectState.messages, summaryMsg],
      },
      output
    );
    setProjectState(merged);
    await syncEngineChangesToCloud(projectState, merged, [summaryMsg]);

    if (autoReadReplies) {
      void handleSpeakText(summaryMsg.content, summaryMsg.id);
    }
  };

  const handleConfirmAdvancePhase = async () => {
    const next = completeCurrentPhaseAndAdvance(projectState);
    const addedMsg = next.messages[next.messages.length - 1];
    setProjectState(next);
    await syncEngineChangesToCloud(projectState, next, addedMsg ? [addedMsg] : []);
  };

  const handleSelectPhase = async (phaseId: InterviewPhaseId) => {
    if (phaseId === projectState.currentPhase) return;
    const phaseDef = getPhaseDefinition(phaseId);
    const now = new Date().toISOString();
    const switchMsg: ChatMessage = {
      id: `switch-${Date.now()}`,
      role: 'assistant',
      phaseId,
      createdAt: now,
      content: `Passiamo insieme al Passo ${phaseDef.id} di 7: "${phaseDef.title}". ${phaseDef.description}\n\n${phaseDef.guidingQuestions[0]}`,
      quickOptions: {
        prompt: 'Puoi toccare una di queste risposte oppure raccontare a voce:',
        options: phaseDef.starterOptions,
        multiSelect: phaseDef.multiSelectStarter,
      },
    };
    const next: ProjectState = {
      ...projectState,
      currentPhase: phaseId,
      messages: [...projectState.messages, switchMsg],
      registry: {
        ...projectState.registry,
        nextAction: `Lavorare al Passo ${phaseDef.id}: ${phaseDef.title}.`,
      },
      lastUpdatedAt: now,
    };
    setProjectState(next);
    await syncEngineChangesToCloud(projectState, next, [switchMsg]);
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
      const res = await fetch('/api/audio-overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectState, focusChapterId }),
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
      const res = await fetch('/api/tone-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectState }),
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

  const handleSignInGoogle = async () => {
    setIsSyncingAuth(true);
    setSyncError(null);
    try {
      await signInWithGoogleForSync();
      setHasGoogleToken(Boolean(getGoogleWorkspaceAccessToken()));
    } catch {
      setSyncError(
        'Accesso con Google annullato o non riuscito. Puoi comunque continuare a usare l’app qui sul telefono.'
      );
      setIsSyncingAuth(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFromSync();
    setHasGoogleToken(false);
    setNotebookList([]);
    setNotebookLmFeedback(null);
    setNotebookLmError(null);
    setDriveFeedback(null);
    setDriveError(null);
    setSyncFeedback(null);
    setSyncError(null);
  };

  const fetchNotebookListWithToken = async (token: string) => {
    try {
      const res = await fetch('/api/notebooklm-mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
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
        return;
      }
      setNotebookList(data.notebooks ?? []);
    } catch {
      setNotebookLmError('Connessione assente durante la lettura di Google NotebookLM.');
    }
  };

  const handleConnectNotebookLm = async () => {
    setIsSyncingNotebookLm(true);
    setNotebookLmError(null);
    setNotebookLmFeedback(null);
    try {
      const { accessToken } = await requestGoogleWorkspaceOAuthToken();
      setHasGoogleToken(true);
      await fetchNotebookListWithToken(accessToken);
      setNotebookLmFeedback(
        'Collegamento con Google NotebookLM pronto! Ora puoi inviare i tuoi ricordi e capitoli.'
      );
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

      const res = await fetch('/api/notebooklm-mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'sync_book',
          notebookName: selectedNotebookName ?? linkedNotebook?.notebookName,
          projectState: activeProjectState,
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
      const { accessToken } = await requestGoogleWorkspaceOAuthToken();
      setHasGoogleToken(true);
      const res = await fetch('/api/google-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action: 'list_folder' }),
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
      const motif = manualCoverMotif ?? deriveCoverMotifFromState(current);
      const coverPngBase64 = generateBookCoverPngBase64({
        authorName: current.registry.authorName,
        title: current.registry.bookWorkingTitle,
        subtitle: current.registry.bookSubtitle,
        tagline: current.registry.coverTagline,
        coverTheme: current.registry.coverTheme,
        coverMotif: motif,
      });

      const res = await fetch('/api/google-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'sync_book',
          projectState: current,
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
    setLinkedNotebook(null);
    setNotebookLmFeedback(null);
    setNotebookLmError(null);
    setLinkedDriveFolder(null);
    setDriveFeedback(null);
    setDriveError(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(MOTIF_STORAGE_KEY);
        window.localStorage.removeItem(NOTEBOOKLM_LINK_KEY);
        window.localStorage.removeItem(GDRIVE_LINK_KEY);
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

  const activeMotif =
    manualCoverMotif ??
    projectState.registry.coverMotif ??
    deriveCoverMotifFromState(projectState);
  const chaptersCount = projectState.chapters.length;
  const isMobileTalkShell = activeTab === 'talk';

  return (
    <div
      className={
        isMobileTalkShell
          ? 'flex h-[100dvh] flex-col overflow-hidden bg-[#FAF8F4] text-[#111827] md:block md:h-auto md:min-h-screen md:overflow-visible md:pb-10'
          : 'min-h-screen bg-[#FAF8F4] pb-24 text-[#111827] md:pb-10'
      }
    >
      {/* Barra superiore compatta */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#D6CEBE] bg-[#FAF8F4]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[50px] max-w-7xl items-center justify-between gap-2 px-3 sm:px-8 md:h-[62px]">
          <button
            type="button"
            onClick={() => selectTab('talk')}
            className="min-w-0 flex-1 truncate text-left font-serif text-base font-bold tracking-tight text-[#111827] hover:text-[#1E3A8A] sm:flex-initial sm:text-lg"
          >
            {getDisplayBookTitle(projectState.registry.bookWorkingTitle)}
          </button>

          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-6 text-[15px] font-bold text-[#374151]"
          >
            <button
              type="button"
              onClick={() => selectTab('talk')}
              className={`py-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'talk'
                  ? 'border-b-2 border-[#1E3A8A] text-[#172554]'
                  : 'hover:text-[#111827]'
              }`}
            >
              Parla / Racconta
            </button>
            <button
              type="button"
              onClick={() => selectTab('ideas')}
              className={`py-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'ideas'
                  ? 'border-b-2 border-[#1E3A8A] text-[#172554]'
                  : 'hover:text-[#111827]'
              }`}
            >
              Ricordi e Fatti {projectState.ideas.length > 0 ? `(${projectState.ideas.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => selectTab('book')}
              className={`py-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'book'
                  ? 'border-b-2 border-[#1E3A8A] text-[#172554]'
                  : 'hover:text-[#111827]'
              }`}
            >
              Il Mio Libro {chaptersCount > 0 ? `(${chaptersCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => selectTab('save')}
              className={`py-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'save'
                  ? 'border-b-2 border-[#1E3A8A] text-[#172554]'
                  : 'hover:text-[#111827]'
              }`}
            >
              Salva / Esporta
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsBookAgentOpen(true)}
              aria-label="Apri Agente Completo del Libro"
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl bg-[#1E3A8A] px-2.5 py-1 text-sm font-bold text-white hover:bg-[#172554] sm:px-3"
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Agente AI</span>
            </button>

            <button
              type="button"
              onClick={() => setLargeTextMode((prev) => !prev)}
              aria-pressed={largeTextMode}
              aria-label={
                largeTextMode
                  ? 'Testo grande attivo per leggere meglio: tocca per testo normale'
                  : 'Attiva testo grande per leggere meglio'
              }
              className={`inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border-2 px-2.5 py-1 text-sm font-bold transition-colors sm:px-3 ${
                largeTextMode
                  ? 'border-[#1E3A8A] bg-[#EEF2FF] text-[#172554]'
                  : 'border-[#D6CEBE] bg-white text-[#111827] hover:bg-[#F3EFE6]'
              }`}
            >
              <Type className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{largeTextMode ? 'Testo +' : 'Testo'}</span>
            </button>

            <PWAInstallButton variant="compact" />

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => selectTab('save')}
                className="hidden min-h-[42px] items-center gap-1.5 rounded-xl border border-[#14532D]/40 bg-[#F0FDF4] px-3 py-1 text-sm font-bold text-[#14532D] sm:inline-flex"
              >
                <Cloud className="h-4 w-4" aria-hidden="true" />
                <span>Sincronizzato</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsExportOpen(true)}
                className="hidden min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-[#172554] sm:inline-flex"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Esporta</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Barra delle 7 fasi */}
      <PhaseProgressBar
        currentPhase={projectState.currentPhase}
        completedPhases={projectState.completedPhases}
        onSelectPhase={(phaseId) => {
          void handleSelectPhase(phaseId);
          selectTab('talk');
        }}
      />

      {/* Contenuto principale */}
      <main
        className={
          isMobileTalkShell
            ? 'mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-3 pt-2.5 pb-[calc(68px+env(safe-area-inset-bottom))] sm:px-8 md:block md:py-6 md:pb-6'
            : 'mx-auto w-full max-w-7xl px-3.5 py-4 sm:px-8 sm:py-6'
        }
      >
        <AnimatePresence mode="wait">
          {activeTab === 'talk' && (
            <motion.div
              key="talk"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="grid h-full min-h-0 grid-cols-1 items-stretch gap-6 md:h-auto md:items-start lg:grid-cols-12"
            >
              <div className="flex h-full min-h-0 flex-col md:block md:h-auto lg:col-span-8">
                <TalkAndCollectView
                  currentPhase={projectState.currentPhase}
                  completedPhases={projectState.completedPhases}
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
                  onRequestPhaseSummary={handleRequestPhaseSummary}
                  onConfirmAdvancePhase={() => void handleConfirmAdvancePhase()}
                  onBuildFullBook={handleBuildFullBook}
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
                  onOpenBookAgent={() => setIsBookAgentOpen(true)}
                  largeTextMode={largeTextMode}
                />
              </div>

              <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
                <ProjectRegistryPanel
                  projectState={projectState}
                  onUpdateTitle={(title) =>
                    handleChangeCoverFields({ bookWorkingTitle: title })
                  }
                  onOpenExportModal={() => setIsExportOpen(true)}
                  onGoToIdeas={() => selectTab('ideas')}
                  onGoToDrafts={() => {
                    setBookSubTab('chapters');
                    selectTab('book');
                  }}
                  onRequestReset={() => setIsResetModalOpen(true)}
                  toneCheckResult={toneCheckResult}
                  isCheckingTone={isCheckingTone}
                  toneCheckError={toneCheckError}
                  onCheckTone={() => void handleCheckTone()}
                />
              </div>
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
                isLoading={isLoading || isCreatingChapter}
                errorMessage={errorMessage}
                assistantFeedback={ideaFeedback}
                onSaveIdea={handleSaveIdea}
                onUpdateIdea={handleUpdateIdea}
                onDeleteIdea={(id) => void handleDeleteIdea(id)}
                onTurnIntoChapter={handleTurnIdeaIntoChapter}
                onBuildChapterFromIdeas={handleBuildChapterFromIdeas}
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
                coverProposals={coverProposals}
                chapters={projectState.chapters}
                ideas={projectState.ideas}
                activeSubTab={bookSubTab}
                selectedChapterId={selectedChapterId}
                isNewChapterBuilderOpen={isNewChapterBuilderOpen}
                studyQuestions={studyQuestions}
                isGeneratingCovers={isGeneratingCovers}
                isRevisingChapter={isRevisingChapter}
                isBuildingFullBook={isBuildingFullBook}
                isCreatingChapter={isCreatingChapter}
                isGeneratingOverviewAudio={isGeneratingOverviewAudio}
                overviewAudioSrc={overviewAudioSrc}
                overviewTurns={overviewTurns}
                overviewAudioError={overviewAudioError}
                errorMessage={errorMessage}
                speakingItemId={speakingItemId}
                onChangeSubTab={setBookSubTab}
                onSelectChapter={setSelectedChapterId}
                onToggleNewChapterBuilder={setIsNewChapterBuilderOpen}
                onChangeCoverFields={handleChangeCoverFields}
                onRequestCoverProposals={() => void handleRequestCoverProposals()}
                onApplyCoverProposal={handleApplyCoverProposal}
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
                largeTextMode={largeTextMode}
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
                projectState={projectState}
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

      {/* 4 grandi schede fisse in basso per smartphone */}
      <nav
        aria-label="Schede principali smartphone"
        className="fixed bottom-0 left-0 right-0 z-40 border-t-2 border-[#D6CEBE] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid h-[64px] max-w-lg grid-cols-4">
          <button
            type="button"
            onClick={() => selectTab('talk')}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[13px] font-bold whitespace-nowrap transition-colors ${
              activeTab === 'talk'
                ? 'bg-[#EEF2FF] text-[#172554]'
                : 'text-[#374151]'
            }`}
          >
            <MessageSquareText className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>Parla</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('ideas')}
            className={`flex flex-col items-center justify-center gap-0.5 border-l border-[#D6CEBE] px-1 text-[13px] font-bold whitespace-nowrap transition-colors ${
              activeTab === 'ideas'
                ? 'bg-[#EEF2FF] text-[#172554]'
                : 'text-[#374151]'
            }`}
          >
            <Lightbulb className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>Ricordi</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('book')}
            className={`flex flex-col items-center justify-center gap-0.5 border-x border-[#D6CEBE] px-1 text-[13px] font-bold whitespace-nowrap transition-colors ${
              activeTab === 'book'
                ? 'bg-[#EEF2FF] text-[#172554]'
                : 'text-[#374151]'
            }`}
          >
            <BookOpen className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>
              Libro{chaptersCount > 0 ? ` (${chaptersCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('save')}
            className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[13px] font-bold whitespace-nowrap transition-colors ${
              activeTab === 'save'
                ? 'bg-[#EEF2FF] text-[#172554]'
                : 'text-[#374151]'
            }`}
          >
            <Download className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>Salva</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        projectState={projectState}
      />

      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] p-6">
            <h2
              id="reset-dialog-title"
              className="font-serif text-2xl font-semibold text-[#1C1917]"
            >
              Vuoi iniziare un progetto nuovo?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#44403C]">
              Questa azione riporterà l’intervista all’inizio su questo dispositivo. Ti consigliamo di scaricare prima una copia nella scheda{' '}
              <strong>Salva / Esporta</strong>.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="min-h-[48px] rounded-xl border border-[#D6CEBE] bg-white px-4 py-2 text-[15px] font-bold text-[#111827]"
              >
                Annulla, conserva tutto
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="min-h-[48px] rounded-xl bg-[#7C2D12] px-4 py-2 text-[15px] font-bold text-white"
              >
                Sì, ricomincia da zero
              </button>
            </div>
          </div>
        </div>
      )}
      {isBookAgentOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Agente Completo del Libro"
        >
          <div className="mx-auto max-w-3xl space-y-3 pb-10">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsBookAgentOpen(false)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 border-[#D6CEBE] bg-white px-4 py-2 text-[16px] font-bold text-[#111827] hover:bg-[#F3EFE6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
                <span>Chiudi e torna al libro</span>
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
