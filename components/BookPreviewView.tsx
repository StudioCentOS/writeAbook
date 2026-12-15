'use client';

import React, { useState } from 'react';
import { fetchWithFirebaseIdToken } from '@/lib/firebase';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  Headphones,
  HelpCircle,
  Loader2,
  Lock,
  MapPin,
  Mic,
  PenLine,
  PlusCircle,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Volume2,
} from 'lucide-react';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  getChapterWordCount,
  type BookChapter,
  type CoverArtStyle,
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
  type IdeaNote,
  type NotebookStudioReport,
} from '@/lib/editorial';
import type { BespokeCoverAsset, ChapterPhotoAttachment } from '@/lib/coverStorage';
import {
  extractCandidatePlacesFromBook,
  extractLocalYearsAndPeople,
  type BookPlaceMarker,
  type ProofreadIssue,
  type WikidataInsight,
  type WikipediaInsight,
} from '@/lib/freeEditorialTools';
import BookCoverStudio from './BookCoverStudio';
import MemoryMapLeaflet from './MemoryMapLeaflet';
import MobileVoiceComposer from './MobileVoiceComposer';

export interface AudioOverviewTurn {
  speaker: 'Marco' | 'Elena';
  line: string;
}

export type BookSubTab = 'chapters' | 'cover' | 'studio' | 'audio';

interface BookPreviewViewProps {
  authorName: string;
  bookTitle: string;
  bookSubtitle: string;
  coverTagline: string;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  defaultBackBlurb: string;
  coverProposals: CoverProposal[];
  coverAsset: BespokeCoverAsset | null;
  chapters: BookChapter[];
  ideas: IdeaNote[];
  activeSubTab: BookSubTab;
  selectedChapterId: string | null;
  isNewChapterBuilderOpen: boolean;
  studyQuestions: string[];
  studioReport: NotebookStudioReport | null;
  isGeneratingStudio: boolean;
  studioError: string | null;
  isGeneratingCovers: boolean;
  isGeneratingArtwork: boolean;
  artworkError?: string | null;
  isRevisingChapter: boolean;
  isBuildingFullBook: boolean;
  isCreatingChapter: boolean;
  isGeneratingOverviewAudio: boolean;
  overviewAudioSrc: string | null;
  overviewTurns: AudioOverviewTurn[];
  overviewAudioError: string | null;
  errorMessage?: string | null;
  speakingItemId: string | null;
  linkedNotebookUrl?: string | null;
  onChangeSubTab: (tab: BookSubTab) => void;
  onSelectChapter: (chapterId: string) => void;
  onToggleNewChapterBuilder: (open: boolean) => void;
  onChangeCoverFields: (patch: {
    bookWorkingTitle?: string;
    bookSubtitle?: string;
    coverTagline?: string;
    coverTheme?: CoverTheme;
    coverMotif?: CoverMotif;
  }) => void;
  onRequestCoverProposals: () => void;
  onApplyCoverProposal: (proposal: CoverProposal) => void;
  onGenerateArtwork: (
    artStyle: CoverArtStyle,
    refinementInstruction?: string
  ) => Promise<void>;
  onUploadCustomCoverImage: (dataUrl: string, fileName: string) => Promise<void>;
  onUpdateBackCoverBlurb: (blurb: string) => Promise<void>;
  onClearArtwork: () => Promise<void>;
  onGenerateStudioReport: (includeWebResearch: boolean) => Promise<void>;
  onAnswerStudioQuestion: (question: string) => void;
  onApproveChapter: (chapterId: string) => void;
  onUnlockChapter: (chapterId: string) => void;
  onUpdateChapterManual: (
    chapterId: string,
    patch: { title: string; summary: string; content: string }
  ) => Promise<void>;
  onDeleteChapter: (chapterId: string) => Promise<void>;
  onMoveChapter: (chapterId: string, direction: 'up' | 'down') => Promise<void>;
  onCreateChapterWithAI: (topic: string, selectedSourceIds: string[]) => Promise<void>;
  onCreateManualChapter: (title: string, content: string) => Promise<void>;
  onRequestChapterRevision: (
    chapterId: string,
    instruction: string,
    mode?: 'revise_chapter' | 'expand_chapter'
  ) => Promise<void>;
  onBuildFullBook: () => Promise<void>;
  onGenerateOverviewAudio: (focusChapterId?: string) => Promise<void>;
  onSpeakText: (text: string, itemId: string) => void;
  onGoToTalk: () => void;
  chapterPhotos?: ChapterPhotoAttachment[];
  onOpenPhotoForChapter?: (chapterId: string) => void;
  onDeleteChapterPhoto?: (photoId: string) => Promise<void>;
  largeTextMode?: boolean;
}

const AI_PRESET_ACTIONS = [
  {
    label: 'Arricchisci scene e dettagli',
    instruction:
      'Arricchisci questo capitolo rendendo le scene più vive, concrete e sensoriali, restando fedele a quanto raccontato dall’autore.',
  },
  {
    label: 'Rendi più fluido',
    instruction:
      'Riscrivi questo capitolo con periodi scorrevoli, verbi attivi e ritmo narrativo ancora più chiaro.',
  },
  {
    label: 'Tono più intimo',
    instruction:
      'Rendi la voce ancora più calda, umana e vicina al lettore, senza retorica.',
  },
];

export default function BookPreviewView({
  authorName,
  bookTitle,
  bookSubtitle,
  coverTagline,
  coverTheme,
  coverMotif,
  defaultBackBlurb,
  coverProposals,
  coverAsset,
  chapters,
  ideas,
  activeSubTab,
  selectedChapterId,
  isNewChapterBuilderOpen,
  studyQuestions,
  studioReport,
  isGeneratingStudio,
  studioError,
  isGeneratingCovers,
  isGeneratingArtwork,
  artworkError,
  isRevisingChapter,
  isBuildingFullBook,
  isCreatingChapter,
  isGeneratingOverviewAudio,
  overviewAudioSrc,
  overviewTurns,
  overviewAudioError,
  errorMessage,
  speakingItemId,
  linkedNotebookUrl,
  onChangeSubTab,
  onSelectChapter,
  onToggleNewChapterBuilder,
  onChangeCoverFields,
  onRequestCoverProposals,
  onApplyCoverProposal,
  onGenerateArtwork,
  onUploadCustomCoverImage,
  onUpdateBackCoverBlurb,
  onClearArtwork,
  onGenerateStudioReport,
  onAnswerStudioQuestion,
  onApproveChapter,
  onUnlockChapter,
  onUpdateChapterManual,
  onDeleteChapter,
  onMoveChapter,
  onCreateChapterWithAI,
  onCreateManualChapter,
  onRequestChapterRevision,
  onBuildFullBook,
  onGenerateOverviewAudio,
  onSpeakText,
  onGoToTalk,
  chapterPhotos = [],
  onOpenPhotoForChapter,
  onDeleteChapterPhoto,
  largeTextMode = false,
}: BookPreviewViewProps) {
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const selectedById = selectedChapterId
    ? sortedChapters.findIndex((c) => c.id === selectedChapterId)
    : -1;
  const safeIndex = selectedById >= 0 ? selectedById : 0;
  const activeChapter = sortedChapters[safeIndex] ?? null;
  const approvedCount = sortedChapters.filter((c) => c.status === 'approvata').length;
  const totalWords = sortedChapters.reduce(
    (sum, c) => sum + getChapterWordCount(c.content || ''),
    0
  );

  // Nuovo capitolo builder state
  const [newTopic, setNewTopic] = useState('');
  const [newManualTitle, setNewManualTitle] = useState('');
  const [selectedIdeaIds, setSelectedIdeaIds] = useState<string[]>([]);

  // Inline manual chapter editor state
  const [manualEditingId, setManualEditingId] = useState<string | null>(null);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualContent, setManualContent] = useState('');

  // AI revision / missing-details answer box
  const [aiEditingId, setAiEditingId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [missingReplyText, setMissingReplyText] = useState('');

  // Safe 2-tap chapter delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Audio overview scope (whole book or single chapter)
  const [audioFocusChapterId, setAudioFocusChapterId] = useState<string>('');

  // Studio web search toggle
  const [includeWebResearch, setIncludeWebResearch] = useState(true);

  // Correttore bozze gratuito (LanguageTool IT) per capitolo
  const [proofreadChapterId, setProofreadChapterId] = useState<string | null>(null);
  const [proofreadIssues, setProofreadIssues] = useState<ProofreadIssue[]>([]);
  const [isProofreading, setIsProofreading] = useState(false);
  const [proofreadError, setProofreadError] = useState<string | null>(null);
  const [proofreadCleanMessage, setProofreadCleanMessage] = useState<string | null>(null);

  // Mappa dei ricordi (OpenStreetMap Nominatim) + Wikipedia Italia in Fatti e Date
  const [placeInput, setPlaceInput] = useState('');
  const [placeMarkers, setPlaceMarkers] = useState<BookPlaceMarker[]>([]);
  const [selectedPlaceIdx, setSelectedPlaceIdx] = useState(0);
  const [isGeocodingPlaces, setIsGeocodingPlaces] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiInsight, setWikiInsight] = useState<WikipediaInsight | null>(null);
  const [wikidataInsights, setWikidataInsights] = useState<WikidataInsight[]>([]);
  const [isSearchingWiki, setIsSearchingWiki] = useState(false);
  const [wikiError, setWikiError] = useState<string | null>(null);

  const localHints = extractLocalYearsAndPeople([
    ...ideas.map((i) => ({ title: i.title, content: i.content })),
    ...sortedChapters.map((c) => ({ title: c.title, content: c.content })),
  ]);
  const detectedPlaceCandidates = extractCandidatePlacesFromBook(
    [
      ...ideas.map((i) => ({ title: i.title, content: i.content })),
      ...sortedChapters.map((c) => ({ title: c.title, content: c.content })),
    ],
    studioReport?.peopleAndPlaces ?? []
  );
  const activeChapterPhotos = activeChapter
    ? chapterPhotos.filter((p) => p.chapterId === activeChapter.id)
    : [];

  const handleProofreadChapter = async (chapter: BookChapter) => {
    if (!chapter.content.trim()) return;
    setProofreadChapterId(chapter.id);
    setIsProofreading(true);
    setProofreadError(null);
    setProofreadCleanMessage(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/free-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'proofread_italian',
          text: chapter.content,
        }),
      });
      const data = (await res.json()) as {
        issues?: ProofreadIssue[];
        error?: string;
      };
      if (!res.ok || data.error) {
        setProofreadError(
          data.error || 'Il controllo ortografico gratuito è momentaneamente occupato.'
        );
        return;
      }
      const issues = data.issues ?? [];
      setProofreadIssues(issues);
      if (issues.length === 0) {
        setProofreadCleanMessage(
          'Ottimo! Non ho trovato errori di ortografia o punteggiatura in questo capitolo.'
        );
      }
    } catch {
      setProofreadError('Connessione assente durante il controllo ortografico.');
    } finally {
      setIsProofreading(false);
    }
  };

  const handleApplyProofreadFix = async (
    chapter: BookChapter,
    issue: ProofreadIssue,
    replacement: string
  ) => {
    const current = chapter.content;
    let nextContent = current;
    let appliedAt = issue.offset;

    if (
      issue.offset >= 0 &&
      issue.length > 0 &&
      current.slice(issue.offset, issue.offset + issue.length) === issue.badText
    ) {
      nextContent =
        current.slice(0, issue.offset) +
        replacement +
        current.slice(issue.offset + issue.length);
    } else if (issue.badText) {
      const fallbackIdx = current.indexOf(issue.badText);
      if (fallbackIdx < 0) return;
      appliedAt = fallbackIdx;
      nextContent =
        current.slice(0, fallbackIdx) +
        replacement +
        current.slice(fallbackIdx + issue.badText.length);
    } else {
      return;
    }

    const delta = replacement.length - (issue.badText.length || issue.length);
    setProofreadIssues((prev) =>
      prev
        .filter((item) => item.id !== issue.id)
        .map((item) =>
          item.offset > appliedAt
            ? { ...item, offset: Math.max(0, item.offset + delta) }
            : item
        )
    );

    await onUpdateChapterManual(chapter.id, {
      title: chapter.title,
      summary: chapter.summary,
      content: nextContent,
    });
  };

  const handleGeocodePlaces = async (customPlacesRaw?: string) => {
    setIsGeocodingPlaces(true);
    setPlaceError(null);

    const typed = (customPlacesRaw ?? placeInput)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const derived = [
      ...(studioReport?.peopleAndPlaces ?? []).map((p) => `${p.name} ${p.roleOrPlace}`),
      ...(studioReport?.peopleAndPlaces ?? []).map((p) => p.roleOrPlace),
      ...(studioReport?.peopleAndPlaces ?? []).map((p) => p.name),
      ...detectedPlaceCandidates,
    ]
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);

    const candidates = typed.length > 0 ? typed : Array.from(new Set(derived)).slice(0, 6);
    if (candidates.length === 0) {
      setIsGeocodingPlaces(false);
      setPlaceError(
        'Scrivi il nome di una città, paese o quartiere qui sopra (es. Napoli, Roma, Trastevere) oppure racconta un luogo nei tuoi ricordi.'
      );
      return;
    }

    try {
      const res = await fetchWithFirebaseIdToken('/api/free-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'geocode_places',
          places: candidates,
        }),
      });
      const data = (await res.json()) as {
        markers?: BookPlaceMarker[];
        error?: string;
      };
      if (!res.ok || data.error) {
        setPlaceError(data.error || 'Impossibile trovare i luoghi sulla mappa.');
        return;
      }
      const markers = data.markers ?? [];
      setPlaceMarkers(markers);
      setSelectedPlaceIdx(0);
      if (markers.length === 0) {
        setPlaceError('Non ho trovato questi luoghi su OpenStreetMap. Prova con il nome esatto della città o del paese.');
      }
    } catch {
      setPlaceError('Connessione assente durante la ricerca su mappa.');
    } finally {
      setIsGeocodingPlaces(false);
    }
  };

  const handleSearchWikipedia = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? wikiQuery).trim();
    if (!q) return;
    if (overrideQuery) setWikiQuery(overrideQuery);
    setIsSearchingWiki(true);
    setWikiError(null);
    try {
      const res = await fetchWithFirebaseIdToken('/api/free-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'wikipedia_context',
          query: q,
        }),
      });
      const data = (await res.json()) as {
        insight?: WikipediaInsight | null;
        wikidata?: WikidataInsight[];
        error?: string;
      };
      if (!res.ok || data.error) {
        setWikiError(data.error || 'Impossibile consultare Wikipedia Italia ora.');
        setWikidataInsights([]);
        return;
      }
      const nextWikidata = Array.isArray(data.wikidata) ? data.wikidata : [];
      setWikidataInsights(nextWikidata);
      if (!data.insight && nextWikidata.length === 0) {
        setWikiInsight(null);
        setWikiError(`Nessuna voce trovata su Wikipedia o Wikidata Italia per «${q}».`);
        return;
      }
      setWikiInsight(data.insight ?? null);
    } catch {
      setWikiError('Connessione assente durante la ricerca su Wikipedia.');
    } finally {
      setIsSearchingWiki(false);
    }
  };

  const toggleSourceChoice = (id: string) => {
    setSelectedIdeaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleStartManualEdit = (chapter: BookChapter) => {
    setManualEditingId(chapter.id);
    setManualTitle(chapter.title);
    setManualSummary(chapter.summary);
    setManualContent(chapter.content);
    setAiEditingId(null);
    setConfirmDeleteId(null);
  };

  const handleSaveManualEdit = async (chapterId: string) => {
    await onUpdateChapterManual(chapterId, {
      title: manualTitle.trim() || 'Capitolo senza titolo',
      summary: manualSummary.trim(),
      content: manualContent.trim(),
    });
    setManualEditingId(null);
  };

  const handleCreateAI = async () => {
    const clean = newTopic.trim();
    if (!clean && selectedIdeaIds.length === 0) return;
    await onCreateChapterWithAI(
      clean || 'Scrivi un nuovo capitolo ordinato e fedele dai ricordi selezionati.',
      selectedIdeaIds
    );
    setNewTopic('');
    setNewManualTitle('');
    setSelectedIdeaIds([]);
  };

  const handleCreateEmpty = async () => {
    const title = newManualTitle.trim() || newTopic.trim() || `Capitolo ${sortedChapters.length + 1}`;
    const body = newManualTitle.trim() ? newTopic.trim() : '';
    await onCreateManualChapter(title, body);
    setNewTopic('');
    setNewManualTitle('');
    setSelectedIdeaIds([]);
  };

  const handleSubmitRevision = async (
    chapterId: string,
    mode: 'revise_chapter' | 'expand_chapter' = 'revise_chapter'
  ) => {
    const clean = revisionNote.trim();
    if (!clean) return;
    await onRequestChapterRevision(chapterId, clean, mode);
    setRevisionNote('');
    setAiEditingId(null);
  };

  const handleSubmitMissingDetailsReply = async (chapterId: string) => {
    const clean = missingReplyText.trim();
    if (!clean) return;
    await onRequestChapterRevision(
      chapterId,
      `L’autore ha appena aggiunto questi dettagli mancanti da integrare fedelmente nel capitolo: "${clean}"`,
      'expand_chapter'
    );
    setMissingReplyText('');
  };

  return (
    <div className="space-y-5">
      {/* Intestazione editoriale pulita + 4 sotto-schede */}
      <section className="border-b border-[#767066] pb-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-[-0.025em] text-[#141413] sm:text-[34px]">
              Il Mio Libro
            </h1>
            <p className="mt-1.5 font-mono text-xs text-[#4E4B45] tabular-nums sm:text-[13px]">
              {sortedChapters.length > 0
                ? `${sortedChapters.length} ${sortedChapters.length === 1 ? 'capitolo' : 'capitoli'} · ${approvedCount} ${approvedCount === 1 ? 'confermato' : 'confermati'} · ${totalWords.toLocaleString('it-IT')} parole`
                : 'Capitoli, copertina illustrata, date e persone, racconto audio.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Sezioni de Il Mio Libro"
            className="grid grid-cols-2 gap-1 rounded-xl border border-[#767066] bg-[#EFE9DE] p-1 sm:flex sm:flex-wrap"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'chapters'}
              onClick={() => onChangeSubTab('chapters')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:px-4 ${
                activeSubTab === 'chapters'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#3D3D3A] hover:bg-[#FAF9F5]/80 hover:text-[#141413]'
              }`}
            >
              Capitoli ({sortedChapters.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'cover'}
              onClick={() => onChangeSubTab('cover')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:px-4 ${
                activeSubTab === 'cover'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#3D3D3A] hover:bg-[#FAF9F5]/80 hover:text-[#141413]'
              }`}
            >
              Copertina
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'studio'}
              onClick={() => onChangeSubTab('studio')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:px-4 ${
                activeSubTab === 'studio'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#3D3D3A] hover:bg-[#FAF9F5]/80 hover:text-[#141413]'
              }`}
            >
              Fatti e Date
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'audio'}
              onClick={() => onChangeSubTab('audio')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:px-4 ${
                activeSubTab === 'audio'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#3D3D3A] hover:bg-[#FAF9F5]/80 hover:text-[#141413]'
              }`}
            >
              Racconto Audio
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}
      </section>

      {/* SOTTO-SCHEDA 1: CAPITOLI */}
      {activeSubTab === 'chapters' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleNewChapterBuilder(!isNewChapterBuilderOpen)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap shrink-0 transition-colors hover:bg-[#8A431F] active:bg-[#6E3418] sm:text-[15px]"
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isNewChapterBuilderOpen ? 'Chiudi creatore capitolo' : 'Scrivi nuovo capitolo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void onBuildFullBook()}
              disabled={isBuildingFullBook || (ideas.length === 0 && sortedChapters.length === 0)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 transition-colors hover:bg-[#EFE9DE] disabled:opacity-50 sm:text-[15px]"
            >
              {isBuildingFullBook ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Preparo i capitoli...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Prepara capitoli dagli appunti</span>
                </>
              )}
            </button>
          </div>

          {isNewChapterBuilderOpen && (
            <section className="rounded-2xl border border-[#767066] bg-[#F5F0E8] p-4 sm:p-6">
              <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413] sm:text-2xl">
                Crea un nuovo capitolo
              </h2>
              <p className="mt-1 text-sm text-[#4E4B45] sm:text-[15px]">
                Di che cosa parla questo capitolo? Puoi parlare al microfono, scrivere due righe o scegliere alcuni ricordi salvati.
              </p>

              <div className="mt-3.5 space-y-3.5">
                <div>
                  <label
                    htmlFor="new-chapter-title"
                    className="mb-1 block text-sm font-semibold text-[#292524]"
                  >
                    Titolo del capitolo (facoltativo — posso sceglierlo io per te)
                  </label>
                  <input
                    id="new-chapter-title"
                    type="text"
                    value={newManualTitle}
                    onChange={(e) => setNewManualTitle(e.target.value)}
                    placeholder="Es. Gli anni della gioventù al porto"
                    className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#141413] placeholder:text-[#4E4B45] focus:border-[#7E3A1B] focus:outline-none sm:text-[15px]"
                  />
                </div>

                {ideas.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-[#141413]">
                      Vuoi includere alcuni ricordi già salvati? (facoltativo)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ideas.slice(-10).map((idea) => {
                        const checked = selectedIdeaIds.includes(idea.id);
                        return (
                          <button
                            key={idea.id}
                            type="button"
                            onClick={() => toggleSourceChoice(idea.id)}
                            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                              checked
                                ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                                : 'border-[#767066] bg-[#FFFFFF] text-[#141413] hover:border-[#7E3A1B]'
                            }`}
                          >
                            {checked && <Check className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />}
                            <span className="max-w-[220px] truncate">{idea.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <MobileVoiceComposer
                  id="new-chapter-voice-input"
                  value={newTopic}
                  onChange={setNewTopic}
                  onSubmit={() => void handleCreateAI()}
                  isSubmitting={isCreatingChapter}
                  placeholder="Racconta a voce o scrivi cosa succede in questo capitolo..."
                  submitLabel={
                    isCreatingChapter ? 'Scrivo capitolo...' : 'Scrivi capitolo'
                  }
                  showSaveDraftButton
                  onSaveDraftOnly={() => void handleCreateEmpty()}
                  saveDraftLabel="Salva bozza vuota a mano"
                  largeTextMode={largeTextMode}
                />
              </div>
            </section>
          )}

          {sortedChapters.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-[#767066] bg-[#F5F0E8] p-6 text-center sm:p-10">
              <BookOpen className="mx-auto h-11 w-11 text-[#7E3A1B]" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-2xl font-normal tracking-[-0.015em] text-[#141413]">
                Il tuo libro aspetta il primo capitolo
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#4E4B45] sm:text-[15px]">
                Premi <strong className="text-[#141413]">Scrivi nuovo capitolo</strong> qui sopra oppure racconta il tuo primo ricordo in <strong className="text-[#141413]">Racconta</strong>.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleNewChapterBuilder(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7E3A1B] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] sm:text-[15px]"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Scrivi primo capitolo qui</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToTalk}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] sm:text-[15px]"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Racconta a voce</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Indice dei capitoli */}
              <aside className="lg:col-span-4">
                <div className="border-b border-[#767066] pb-3">
                  <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413]">
                    Indice del volume
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4E4B45]">
                    Tocca un capitolo per leggerlo sulla pagina stampabile.
                  </p>
                </div>
                <ol className="mt-2.5 divide-y divide-[#767066]">
                  {sortedChapters.map((chapter) => {
                    const isSelected = activeChapter?.id === chapter.id;
                    const isApproved = chapter.status === 'approvata';
                    return (
                      <li key={chapter.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectChapter(chapter.id);
                            setManualEditingId(null);
                            setAiEditingId(null);
                            setConfirmDeleteId(null);
                            setProofreadChapterId(null);
                            setProofreadIssues([]);
                            setProofreadError(null);
                            setProofreadCleanMessage(null);
                          }}
                          className={`flex min-h-[54px] w-full items-start justify-between gap-2 rounded-xl px-3.5 py-3 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#EFE9DE] text-[#141413]'
                              : 'hover:bg-[#F5F0E8]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`font-mono text-[11px] font-medium uppercase tracking-wider ${
                                isSelected ? 'text-[#6E3418]' : 'text-[#4E4B45]'
                              }`}
                            >
                              Capitolo {chapter.order} ·{' '}
                              <span className="tabular-nums">
                                {getChapterWordCount(chapter.content)} parole
                              </span>
                            </p>
                            <p className="mt-0.5 font-serif text-[17px] font-medium leading-snug text-[#141413]">
                              {chapter.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#4E4B45]">
                              {BOOK_CHAPTER_STATUS_LABELS[chapter.status]}
                            </p>
                          </div>
                          {isApproved && (
                            <CheckCircle2
                              className="mt-1 h-4 w-4 shrink-0 text-[#1F5130]"
                              aria-label="Approvato"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </aside>

              {/* Foglio d'archivio per la lettura e revisione del capitolo */}
              {activeChapter && (
                <article className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-6 shadow-[0_8px_30px_rgba(20,20,19,0.04)] sm:p-10 lg:col-span-8">
                  <div className="mx-auto max-w-2xl">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#767066] pb-5">
                      <div>
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#6E3418]">
                          Capitolo {activeChapter.order} di {sortedChapters.length}
                        </span>
                        <h2 className="mt-1.5 font-serif text-3xl font-normal leading-[1.12] tracking-[-0.02em] text-[#141413] sm:text-[34px]">
                          {activeChapter.title}
                        </h2>
                        <p className="mt-2 font-mono text-xs text-[#4E4B45] tabular-nums">
                          {BOOK_CHAPTER_STATUS_LABELS[activeChapter.status]} ·{' '}
                          {getChapterWordCount(activeChapter.content)} parole
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSpeakText(
                              `Capitolo ${activeChapter.order}: ${activeChapter.title}. ${activeChapter.content || activeChapter.summary}`,
                              activeChapter.id
                            )
                          }
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                            speakingItemId === activeChapter.id
                              ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                              : 'border-[#767066] bg-[#FAF9F5] text-[#141413] hover:bg-[#EFE9DE]'
                          }`}
                        >
                          <Volume2
                            className={`h-4 w-4 ${
                              speakingItemId === activeChapter.id
                                ? 'text-[#7E3A1B]'
                                : 'text-[#6E3418]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {speakingItemId === activeChapter.id
                              ? 'Ferma voce'
                              : 'Ascolta'}
                          </span>
                        </button>

                        {onOpenPhotoForChapter && (
                          <button
                            type="button"
                            onClick={() => onOpenPhotoForChapter(activeChapter.id)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE] sm:text-sm"
                          >
                            <Camera className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                            <span>Allega foto di famiglia</span>
                          </button>
                        )}

                        {activeChapter.status !== 'approvata' && (
                          <button
                            type="button"
                            onClick={() =>
                              manualEditingId === activeChapter.id
                                ? setManualEditingId(null)
                                : handleStartManualEdit(activeChapter)
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE] sm:text-sm"
                          >
                            <PenLine className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                            <span>
                              {manualEditingId === activeChapter.id
                                ? 'Chiudi editor'
                                : 'Modifica testo'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {manualEditingId === activeChapter.id ? (
                      <div className="mt-5 space-y-3.5 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4 sm:p-5">
                        <p className="text-sm font-medium text-[#6E3418]">
                          Modifica liberamente titolo e testo del capitolo
                        </p>
                        <div>
                          <label
                            htmlFor="manual-chapter-title"
                            className="mb-1 block text-sm font-medium text-[#141413]"
                          >
                            Titolo
                          </label>
                          <input
                            id="manual-chapter-title"
                            type="text"
                            value={manualTitle}
                            onChange={(e) => setManualTitle(e.target.value)}
                            className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-2 text-base font-medium text-[#141413]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="manual-chapter-summary"
                            className="mb-1 block text-sm font-medium text-[#141413]"
                          >
                            Riassunto breve (facoltativo)
                          </label>
                          <input
                            id="manual-chapter-summary"
                            type="text"
                            value={manualSummary}
                            onChange={(e) => setManualSummary(e.target.value)}
                            className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#141413] sm:text-[15px]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="manual-chapter-content"
                            className="mb-1 block text-sm font-medium text-[#141413]"
                          >
                            Testo del capitolo
                          </label>
                          <textarea
                            id="manual-chapter-content"
                            rows={12}
                            value={manualContent}
                            onChange={(e) => setManualContent(e.target.value)}
                            className="w-full rounded-xl border border-[#767066] bg-[#FFFFFF] p-3.5 font-serif text-base leading-[1.8] text-[#141413]"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSaveManualEdit(activeChapter.id)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F]"
                          >
                            <Save className="h-4 w-4" aria-hidden="true" />
                            <span>Salva modifiche</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setManualEditingId(null)}
                            className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141413]"
                          >
                            Annulla
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {activeChapter.summary && (
                          <p className="mt-5 border-b border-[#767066] pb-4 font-serif text-base italic leading-relaxed text-[#4E4B45]">
                            {activeChapter.summary}
                          </p>
                        )}

                        <div
                          className={`mt-6 space-y-5 font-serif leading-[1.85] text-[#252523] ${
                            largeTextMode
                              ? 'text-[19px] sm:text-[20px]'
                              : 'text-[17px] sm:text-[18px]'
                          }`}
                        >
                          {activeChapter.content ? (
                            activeChapter.content
                              .split(/\n{2,}/)
                              .filter((p) => p.trim().length > 0)
                              .map((paragraph, pIdx) => (
                                <p
                                  key={pIdx}
                                  className={`whitespace-pre-wrap ${
                                    pIdx === 0 && paragraph.trim().length > 40
                                      ? 'editorial-drop-cap'
                                      : ''
                                  }`}
                                >
                                  {paragraph}
                                </p>
                              ))
                          ) : (
                            <p className="text-[16px] italic text-[#4E4B45]">
                              Questo capitolo è ancora vuoto. Tocca <strong className="text-[#141413]">Modifica testo</strong> o chiedi di scriverlo qui sotto dai tuoi appunti.
                            </p>
                          )}
                        </div>

                        {activeChapterPhotos.length > 0 && (
                          <div className="mt-7 space-y-3 border-t border-[#767066] pt-5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Camera className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                                <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                                  Album di famiglia del capitolo ({activeChapterPhotos.length})
                                </p>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              {activeChapterPhotos.map((photo) => (
                                <figure
                                  key={photo.id}
                                  className="overflow-hidden rounded-xl border border-[#767066] bg-[#FAF9F5]"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={photo.dataUrl}
                                    alt={photo.title}
                                    className="h-48 w-full object-cover"
                                  />
                                  <figcaption className="space-y-1.5 p-3.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="font-serif text-base font-medium text-[#141413]">
                                        {photo.title}
                                      </p>
                                      {onDeleteChapterPhoto && (
                                        <button
                                          type="button"
                                          onClick={() => void onDeleteChapterPhoto(photo.id)}
                                          aria-label={`Rimuovi foto ${photo.title}`}
                                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#4E4B45] hover:bg-[#FDF2F2] hover:text-[#8F2D2D]"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        </button>
                                      )}
                                    </div>
                                    {photo.eraOrPlaceHint && (
                                      <p className="text-xs font-medium text-[#6E3418]">
                                        {photo.eraOrPlaceHint}
                                      </p>
                                    )}
                                    <p className="text-sm leading-relaxed text-[#3D3D3A]">
                                      {photo.caption}
                                    </p>
                                  </figcaption>
                                </figure>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {activeChapter.missingDetails.length > 0 &&
                      activeChapter.status !== 'approvata' && (
                        <div className="mt-7 rounded-xl border border-[#E8A55A]/45 bg-[#FFF9F2] p-4">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle
                              className="mt-0.5 h-5 w-5 shrink-0 text-[#6E3418]"
                              aria-hidden="true"
                            />
                            <div className="flex-1">
                              <p className="text-sm font-semibold text-[#6E3418] sm:text-[15px]">
                                Dettagli da chiarire con l’autore:
                              </p>
                              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[#3D3D3A] sm:text-[15px]">
                                {activeChapter.missingDetails.map((detail, idx) => (
                                  <li key={idx}>{detail}</li>
                                ))}
                              </ul>

                              <div className="mt-3">
                                <MobileVoiceComposer
                                  id="missing-detail-voice"
                                  value={missingReplyText}
                                  onChange={setMissingReplyText}
                                  onSubmit={() => void handleSubmitMissingDetailsReply(activeChapter.id)}
                                  isSubmitting={isRevisingChapter}
                                  placeholder="Rispondi a voce o scrivi i dettagli mancanti..."
                                  submitLabel="Completa capitolo"
                                  largeTextMode={largeTextMode}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                    {studyQuestions.length > 0 && activeChapter.status !== 'approvata' && (
                      <div className="mt-6 border-t border-[#767066] pt-4">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                          Spunti per approfondire questo capitolo
                        </p>
                        <div className="mt-2.5 flex flex-col gap-2">
                          {studyQuestions.map((q, qIdx) => (
                            <button
                              key={qIdx}
                              type="button"
                              onClick={() => {
                                setAiEditingId(activeChapter.id);
                                setRevisionNote(`Risposta alla domanda "${q}": `);
                              }}
                              className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-left text-sm font-medium text-[#141413] hover:border-[#7E3A1B] hover:bg-[#F5F0E8]"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Barra inferiore capitolo */}
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#767066] pt-5">
                      {activeChapter.status === 'approvata' ? (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#1F5130]">
                            <Lock className="h-4 w-4" aria-hidden="true" />
                            <span>Approvato e protetto</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onUnlockChapter(activeChapter.id)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                          >
                            <Unlock className="h-4 w-4" aria-hidden="true" />
                            <span>Sblocca</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onApproveChapter(activeChapter.id)}
                            disabled={!activeChapter.content.trim()}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Mi piace, confermo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAiEditingId(
                                aiEditingId === activeChapter.id ? null : activeChapter.id
                              );
                              setManualEditingId(null);
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#F5F0E8] px-3.5 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                          >
                            <Edit3 className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                            <span>Migliora o allunga</span>
                          </button>

                          {activeChapter.content.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleProofreadChapter(activeChapter)}
                              disabled={isProofreading}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-50"
                            >
                              {isProofreading && proofreadChapterId === activeChapter.id ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin text-[#1F5130]" aria-hidden="true" />
                                  <span>Controllo bozze...</span>
                                </>
                              ) : (
                                <>
                                  <CheckCheck className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                                  <span>Controlla ortografia</span>
                                </>
                              )}
                            </button>
                          )}

                          {confirmDeleteId === activeChapter.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  void onDeleteChapter(activeChapter.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[44px] rounded-xl bg-[#8F2D2D] px-3.5 py-2 text-sm font-semibold text-[#FFFFFF]"
                              >
                                Sì, elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm font-medium text-[#141413]"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(activeChapter.id)}
                              aria-label={`Elimina capitolo ${activeChapter.title}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm font-medium text-[#4E4B45] hover:border-[#8F2D2D] hover:text-[#8F2D2D]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Elimina</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {sortedChapters.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => void onMoveChapter(activeChapter.id, 'up')}
                              disabled={safeIndex === 0}
                              aria-label={`Sposta prima nell'indice ${activeChapter.title}`}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-40"
                            >
                              <ArrowUp className="h-4 w-4" aria-hidden="true" />
                              <span>Su</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onMoveChapter(activeChapter.id, 'down')}
                              disabled={safeIndex >= sortedChapters.length - 1}
                              aria-label={`Sposta dopo nell'indice ${activeChapter.title}`}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-40"
                            >
                              <ArrowDown className="h-4 w-4" aria-hidden="true" />
                              <span>Giù</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const prev = sortedChapters[safeIndex - 1];
                            if (prev) onSelectChapter(prev.id);
                          }}
                          disabled={safeIndex === 0}
                          aria-label="Capitolo precedente"
                          className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#767066] bg-[#FAF9F5] text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-40"
                        >
                          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = sortedChapters[safeIndex + 1];
                            if (next) onSelectChapter(next.id);
                          }}
                          disabled={safeIndex >= sortedChapters.length - 1}
                          aria-label="Capitolo successivo"
                          className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#767066] bg-[#FAF9F5] text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-40"
                        >
                          <ChevronRight className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {aiEditingId === activeChapter.id && (
                      <div className="mt-4 space-y-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
                        <p className="text-sm font-medium text-[#141413]">
                          Scegli un miglioramento oppure scrivimi cosa cambiare:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {AI_PRESET_ACTIONS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              disabled={isRevisingChapter}
                              onClick={() =>
                                void onRequestChapterRevision(
                                  activeChapter.id,
                                  preset.instruction,
                                  'expand_chapter'
                                )
                              }
                              className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#141413] hover:border-[#7E3A1B] disabled:opacity-50"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <MobileVoiceComposer
                          id="chapter-revision-input"
                          value={revisionNote}
                          onChange={setRevisionNote}
                          onSubmit={() =>
                            void handleSubmitRevision(activeChapter.id, 'revise_chapter')
                          }
                          isSubmitting={isRevisingChapter}
                          placeholder="Parla a voce o scrivi cosa vuoi cambiare o aggiungere..."
                          submitLabel={
                            isRevisingChapter ? 'Riscrivo...' : 'Applica modifica'
                          }
                          largeTextMode={largeTextMode}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setAiEditingId(null)}
                            className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-1.5 text-sm font-medium text-[#141413]"
                          >
                            Chiudi
                          </button>
                        </div>
                      </div>
                    )}

                    {proofreadChapterId === activeChapter.id &&
                      (proofreadError || proofreadCleanMessage || proofreadIssues.length > 0) && (
                        <div className="mt-4 space-y-3 rounded-xl border border-[#767066] bg-[#FAF9F5] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CheckCheck className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                              <p className="text-sm font-semibold text-[#141413]">
                                Correttore bozze gratuito (italiano)
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setProofreadChapterId(null);
                                setProofreadIssues([]);
                                setProofreadError(null);
                                setProofreadCleanMessage(null);
                              }}
                              className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#141413]"
                            >
                              Chiudi
                            </button>
                          </div>

                          {proofreadError && (
                            <p
                              role="alert"
                              className="rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm text-[#8F2D2D]"
                            >
                              {proofreadError}
                            </p>
                          )}

                          {proofreadCleanMessage && (
                            <p className="rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]">
                              {proofreadCleanMessage}
                            </p>
                          )}

                          {proofreadIssues.length > 0 && (
                            <ul className="space-y-2.5">
                              {proofreadIssues.map((issue) => (
                                <li
                                  key={issue.id}
                                  className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-3.5 text-sm"
                                >
                                  <p className="font-medium text-[#141413]">
                                    <span className="rounded bg-[#FDF2F2] px-1.5 py-0.5 font-mono text-xs text-[#8F2D2D]">
                                      {issue.badText || '…'}
                                    </span>{' '}
                                    — {issue.message}
                                  </p>
                                  {issue.replacements.length > 0 && (
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs text-[#4E4B45]">Correggi con:</span>
                                      {issue.replacements.map((rep) => (
                                        <button
                                          key={rep}
                                          type="button"
                                          onClick={() =>
                                            void handleApplyProofreadFix(
                                              activeChapter,
                                              issue,
                                              rep
                                            )
                                          }
                                          className="min-h-[44px] rounded-lg border border-[#1F5130]/35 bg-[#F2F8F4] px-2.5 py-1 text-xs font-semibold text-[#1F5130] hover:bg-[#1F5130] hover:text-white"
                                        >
                                          {rep}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                  </div>
                </article>
              )}
            </div>
          )}
        </div>
      )}

      {/* SOTTO-SCHEDA 2: COPERTINA 3D & ATELIER */}
      {activeSubTab === 'cover' && (
        <BookCoverStudio
          authorName={authorName}
          title={bookTitle}
          subtitle={bookSubtitle}
          tagline={coverTagline}
          coverTheme={coverTheme}
          coverMotif={coverMotif}
          chapterCount={sortedChapters.length}
          defaultBackBlurb={defaultBackBlurb}
          coverProposals={coverProposals}
          coverAsset={coverAsset}
          isGeneratingCovers={isGeneratingCovers}
          isGeneratingArtwork={isGeneratingArtwork}
          artworkError={artworkError}
          onChangeCoverFields={onChangeCoverFields}
          onRequestCoverProposals={onRequestCoverProposals}
          onApplyCoverProposal={onApplyCoverProposal}
          onGenerateArtwork={onGenerateArtwork}
          onUploadCustomCoverImage={onUploadCustomCoverImage}
          onUpdateBackCoverBlurb={onUpdateBackCoverBlurb}
          onClearArtwork={onClearArtwork}
        />
      )}

      {/* SOTTO-SCHEDA 3: STUDIO & RICERCA (NOTEBOOKLM STUDIO + GOOGLE SEARCH) */}
      {activeSubTab === 'studio' && (
        <section className="rounded-2xl border border-[#767066] bg-[#F5F0E8] p-5 sm:p-6 space-y-6">
          <div className="flex flex-col gap-3 border-b border-[#767066] pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#6E3418]">
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em]">
                  Ordine e Verifiche
                </span>
              </div>
              <h2 className="mt-1.5 font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413] sm:text-[28px]">
                Date, Persone e Fatti del Libro
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#4E4B45] sm:text-[15px]">
                Riordina automaticamente date, persone, luoghi e controlla se manca qualche dettaglio storico.
              </p>
            </div>

            {linkedNotebookUrl && (
              <a
                href={linkedNotebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE]"
              >
                <span>Apri taccuino esterno</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#6E3418]" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#141413]">
              <input
                type="checkbox"
                checked={includeWebResearch}
                onChange={(e) => setIncludeWebResearch(e.target.checked)}
                className="h-4 w-4 accent-[#7E3A1B]"
              />
              <span>Controlla anche date storiche e luoghi</span>
            </label>

            <button
              type="button"
              disabled={
                isGeneratingStudio || (ideas.length === 0 && sortedChapters.length === 0)
              }
              onClick={() => void onGenerateStudioReport(includeWebResearch)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#7E3A1B] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap shrink-0 hover:bg-[#8A431F] disabled:opacity-50"
            >
              {isGeneratingStudio ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Metto in ordine...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {studioReport
                      ? 'Aggiorna elenco fatti e date'
                      : 'Riordina fatti, date e persone'}
                  </span>
                </>
              )}
            </button>
          </div>

          {studioError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{studioError}</span>
            </div>
          )}

          {studioReport ? (
            <div className="space-y-6">
              {/* Ritratto editoriale */}
              <div className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
                <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                  Ritratto dell’opera
                </p>
                <p className="mt-2 font-serif text-lg leading-relaxed text-[#141413]">
                  {studioReport.executiveSummary}
                </p>
                {studioReport.narrativeThemes.length > 0 && (
                  <p className="mt-3 text-xs font-medium text-[#4E4B45] sm:text-sm">
                    Temi chiave: {studioReport.narrativeThemes.join(' · ')}
                  </p>
                )}
              </div>

              {/* Cronologia + Personaggi e Luoghi */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
                  <div className="flex items-center gap-2 border-b border-[#767066] pb-2.5">
                    <Calendar className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                    <h3 className="font-serif text-xl font-normal text-[#141413]">
                      Cronologia dell’opera
                    </h3>
                  </div>
                  {studioReport.timeline.length === 0 ? (
                    <p className="text-sm text-[#4E4B45]">
                      Nessuna data o sequenza temporale estratta ancora.
                    </p>
                  ) : (
                    <ol className="divide-y divide-[#767066]">
                      {studioReport.timeline.map((item, idx) => (
                        <li key={idx} className="py-2.5">
                          <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#6E3418] tabular-nums">
                            {item.period} · {item.sourceTitle}
                          </p>
                          <p className="mt-0.5 text-sm leading-relaxed text-[#3D3D3A]">
                            {item.event}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                <div className="space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
                  <div className="flex items-center gap-2 border-b border-[#767066] pb-2.5">
                    <Users className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                    <h3 className="font-serif text-xl font-normal text-[#141413]">
                      Personaggi e Luoghi
                    </h3>
                  </div>
                  {studioReport.peopleAndPlaces.length === 0 ? (
                    <p className="text-sm text-[#4E4B45]">
                      Nessun personaggio o luogo registrato ancora.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#767066]">
                      {studioReport.peopleAndPlaces.map((ent, idx) => (
                        <li key={idx} className="py-2.5">
                          <p className="font-serif text-[17px] font-medium text-[#141413]">
                            {ent.name}{' '}
                            <span className="font-sans text-xs font-normal text-[#4E4B45]">
                              · {ent.roleOrPlace}
                            </span>
                          </p>
                          <p className="mt-0.5 text-sm text-[#4E4B45]">{ent.detail}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Verifiche storiche & Fatti */}
              {studioReport.factualChecks.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Verifiche di coerenza e contesto
                  </h3>
                  <ul className="divide-y divide-[#767066]">
                    {studioReport.factualChecks.map((chk, idx) => (
                      <li key={idx} className="py-2.5">
                        <p className="text-sm font-semibold text-[#141413]">
                          {chk.claim}{' '}
                          <span
                            className={`text-xs font-medium ${
                              chk.confidence === 'confermato'
                                ? 'text-[#1F5130]'
                                : chk.confidence === 'da_chiarire'
                                  ? 'text-[#8F2D2D]'
                                  : 'text-[#6E3418]'
                            }`}
                          >
                            ·{' '}
                            {chk.confidence === 'confermato'
                              ? 'Confermato dall’autore'
                              : chk.confidence === 'da_chiarire'
                                ? 'Da chiarire'
                                : 'Contesto verificato'}
                          </span>
                        </p>
                        <p className="mt-0.5 text-sm text-[#4E4B45]">
                          {chk.verificationNote}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Fonti Web verificate tramite Google Search */}
              {studioReport.webSources.length > 0 && (
                <div className="space-y-2 rounded-xl border border-[#767066] bg-[#FFFFFF] p-4">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wide text-[#6E3418]">
                    <Globe className="h-4 w-4" aria-hidden="true" />
                    <span>Fonti consultate tramite Ricerca Google</span>
                  </div>
                  <ul className="space-y-1.5 text-sm">
                    {studioReport.webSources.map((src, idx) => (
                      <li key={idx}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-medium text-[#6E3418] underline underline-offset-2 hover:text-[#141413]"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{src.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Domande mirate per l'autore */}
              {studioReport.authorQuestions.length > 0 && (
                <div className="space-y-3 border-t border-[#767066] pt-4">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                    <h3 className="font-serif text-xl font-normal text-[#141413]">
                      Domande mirate per arricchire il libro (tocca per rispondere in Parla)
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {studioReport.authorQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onAnswerStudioQuestion(q)}
                        className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] p-3 text-left text-sm font-medium text-[#141413] transition-colors hover:border-[#7E3A1B] hover:bg-[#FAF9F5]"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#767066] bg-[#FFFFFF] p-6 text-center">
              <p className="font-serif text-xl font-normal text-[#141413]">
                La tua cronologia ti aspetta qui
              </p>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#4E4B45]">
                Con un tocco metto in ordine anni, persone, luoghi e verifico eventuali dettagli storici dei tuoi appunti.
              </p>
            </div>
          )}

          {/* Scheda automatica istantanea: Persone e Anni del tuo Libro */}
          {(localHints.people.length > 0 || localHints.years.length > 0) && (
            <div className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#767066] pb-3">
                <div>
                  <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#1F5130]">
                    Estratto automatico dai tuoi testi
                  </p>
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Persone e Anni del tuo Libro
                  </h3>
                </div>
                <span className="font-mono text-xs text-[#4E4B45] tabular-nums">
                  {localHints.people.length} legami · {localHints.years.length} anni
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#141413]">
                    <Users className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                    <span>Persone e familiari citati</span>
                  </p>
                  {localHints.people.length === 0 ? (
                    <p className="text-sm text-[#4E4B45]">
                      Nomina genitori, nonni, amici o parenti nei ricordi per vederli qui in automatico.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {localHints.people.map((person) => (
                        <li
                          key={person.name}
                          className="flex items-start justify-between gap-2 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-[#141413]">{person.name}</p>
                            <p className="text-xs text-[#4E4B45]">
                              Citato in: {person.sources.join(', ')}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-[#6E3418] tabular-nums">
                            {person.mentions}x
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#141413]">
                    <Calendar className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                    <span>Anni individuati nella storia</span>
                  </p>
                  {localHints.years.length === 0 ? (
                    <p className="text-sm text-[#4E4B45]">
                      Quando nomini un anno (es. 1968, 1982) lo aggiungo subito alla tua linea del tempo.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {localHints.years.map((item) => (
                        <li
                          key={item.year}
                          className="rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-2 text-sm"
                        >
                          <p className="font-mono text-xs font-semibold text-[#6E3418] tabular-nums">
                            {item.year} · {item.sourceTitle}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#3D3D3A]">
                            {item.excerpt}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Mappa dei Ricordi (OpenStreetMap + Leaflet gratuita) + Verifica storica Wikipedia & Wikidata Italia */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Mappa dei Ricordi */}
            <div className="space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#767066] pb-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Mappa dei Ricordi (Leaflet &amp; OpenStreetMap)
                  </h3>
                </div>
                {detectedPlaceCandidates.length > 0 && (
                  <button
                    type="button"
                    disabled={isGeocodingPlaces}
                    onClick={() => {
                      const joined = detectedPlaceCandidates.slice(0, 6).join(', ');
                      setPlaceInput(joined);
                      void handleGeocodePlaces(joined);
                    }}
                    className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#6E3418] hover:border-[#7E3A1B] disabled:opacity-50"
                  >
                    Trova luoghi dai ricordi
                  </button>
                )}
              </div>
              <p className="text-sm text-[#4E4B45]">
                Inserisci città, paesi o quartieri del tuo libro separati da virgola, oppure estraili automaticamente dai tuoi ricordi.
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="places-map-input" className="sr-only">
                  Città o luoghi del libro
                </label>
                <input
                  id="places-map-input"
                  type="text"
                  value={placeInput}
                  onChange={(e) => setPlaceInput(e.target.value)}
                  placeholder="Es. Napoli, Sorrento, Roma"
                  className="min-h-[44px] flex-1 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#141413]"
                />
                <button
                  type="button"
                  onClick={() => void handleGeocodePlaces()}
                  disabled={isGeocodingPlaces}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#181715] px-4 py-2 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-50"
                >
                  {isGeocodingPlaces ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Cerco...</span>
                    </>
                  ) : (
                    <>
                      <MapPin className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                      <span>Mostra su mappa</span>
                    </>
                  )}
                </button>
              </div>

              {placeError && (
                <p className="rounded-xl border border-[#8F2D2D]/25 bg-[#FDF2F2] p-3 text-sm text-[#8F2D2D]">
                  {placeError}
                </p>
              )}

              {placeMarkers.length > 0 && (() => {
                const activeMarker = placeMarkers[selectedPlaceIdx] ?? placeMarkers[0];
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {placeMarkers.map((m, idx) => (
                        <button
                          key={`${m.label}-${idx}`}
                          type="button"
                          onClick={() => setSelectedPlaceIdx(idx)}
                          className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            idx === selectedPlaceIdx
                              ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                              : 'border-[#767066] bg-[#FAF9F5] text-[#141413] hover:border-[#7E3A1B]'
                          }`}
                        >
                          {idx + 1}. {m.label}
                        </button>
                      ))}
                    </div>

                    <MemoryMapLeaflet
                      markers={placeMarkers}
                      selectedIndex={selectedPlaceIdx}
                      onSelectMarker={setSelectedPlaceIdx}
                    />

                    <div className="flex items-center justify-between gap-2 text-xs text-[#4E4B45]">
                      <span className="truncate">{activeMarker.displayName}</span>
                      <a
                        href={activeMarker.osmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-[#6E3418] underline"
                      >
                        <span>Apri su OpenStreetMap</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Wikipedia & Wikidata Italia Storica */}
            <div className="space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-5">
              <div className="flex items-center gap-2 border-b border-[#767066] pb-2.5">
                <Globe className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                <h3 className="font-serif text-xl font-normal text-[#141413]">
                  Verifica su Wikipedia &amp; Wikidata Italia
                </h3>
              </div>
              <p className="text-sm text-[#4E4B45]">
                Controlla gratuitamente date storiche, grafia dei luoghi, canzoni o personaggi citati nei tuoi ricordi.
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="wiki-search-input" className="sr-only">
                  Argomento storico da verificare
                </label>
                <input
                  id="wiki-search-input"
                  type="text"
                  value={wikiQuery}
                  onChange={(e) => setWikiQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchWikipedia();
                    }
                  }}
                  placeholder="Es. Terremoto dell'Irpinia 1980, Fiat 500..."
                  className="min-h-[44px] flex-1 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#141413]"
                />
                <button
                  type="button"
                  onClick={() => void handleSearchWikipedia()}
                  disabled={isSearchingWiki || !wikiQuery.trim()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-50"
                >
                  {isSearchingWiki ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Cerco...</span>
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" aria-hidden="true" />
                      <span>Verifica</span>
                    </>
                  )}
                </button>
              </div>

              {studioReport && studioReport.narrativeThemes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {studioReport.narrativeThemes.slice(0, 4).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => void handleSearchWikipedia(theme)}
                      className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#141413] hover:border-[#7E3A1B]"
                    >
                      {theme}
                    </button>
                  ))}
                </div>
              )}

              {wikiError && (
                <p className="rounded-xl border border-[#8F2D2D]/25 bg-[#FDF2F2] p-3 text-sm text-[#8F2D2D]">
                  {wikiError}
                </p>
              )}

              {wikiInsight && (
                <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-4">
                  <p className="font-serif text-lg font-medium text-[#141413]">
                    {wikiInsight.title}
                  </p>
                  {wikiInsight.description && (
                    <p className="mt-0.5 text-xs font-medium text-[#6E3418]">
                      {wikiInsight.description}
                    </p>
                  )}
                  <p className="mt-2 text-sm leading-relaxed text-[#3D3D3A]">
                    {wikiInsight.extract}
                  </p>
                  <a
                    href={wikiInsight.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F5130] underline"
                  >
                    <span>Leggi scheda completa su Wikipedia Italia</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              {wikidataInsights.length > 0 && (
                <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#4E4B45]">
                    Voci correlate su Wikidata Italia
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {wikidataInsights.map((wd) => (
                      <li key={wd.id} className="text-xs leading-relaxed">
                        <a
                          href={wd.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#141413] underline underline-offset-2 hover:text-[#6E3418]"
                        >
                          {wd.label} ({wd.id})
                        </a>
                        {wd.description ? (
                          <span className="text-[#4E4B45]"> — {wd.description}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SOTTO-SCHEDA 4: RACCONTO AUDIO */}
      {activeSubTab === 'audio' && (
        <section className="rounded-2xl bg-[#181715] p-5 text-[#FAF9F5] sm:p-8">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#E8A37C]">
            Ascolto del Libro · Due voci
          </p>
          <h2 className="mt-1.5 font-serif text-2xl font-normal tracking-[-0.02em] text-[#FAF9F5] sm:text-3xl">
            Racconto Audio del tuo libro (Marco &amp; Elena)
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#C9C5BC] sm:text-[15px]">
            Scegli se ascoltare una conversazione su <strong className="text-[#FAF9F5]">tutto il libro</strong> oppure su <strong className="text-[#FAF9F5]">un singolo capitolo</strong>.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAudioFocusChapterId('')}
              className={`min-h-[44px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                audioFocusChapterId === ''
                  ? 'border-[#7E3A1B] bg-[#7E3A1B] text-[#FFFFFF]'
                  : 'border-[#33302B] bg-[#252320] text-[#FAF9F5] hover:border-[#4E4B45]'
              }`}
            >
              Tutto il libro
            </button>
            {sortedChapters.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setAudioFocusChapterId(c.id)}
                className={`min-h-[44px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  audioFocusChapterId === c.id
                    ? 'border-[#7E3A1B] bg-[#7E3A1B] text-[#FFFFFF]'
                    : 'border-[#33302B] bg-[#252320] text-[#FAF9F5] hover:border-[#4E4B45]'
                }`}
              >
                Cap. {c.order}: {c.title}
              </button>
            ))}
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={() =>
                void onGenerateOverviewAudio(audioFocusChapterId || undefined)
              }
              disabled={
                isGeneratingOverviewAudio ||
                (ideas.length === 0 && sortedChapters.length === 0)
              }
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#7E3A1B] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#8A431F] disabled:opacity-50 sm:text-[15px]"
            >
              {isGeneratingOverviewAudio ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Preparo il racconto audio...</span>
                </>
              ) : (
                <>
                  <Headphones className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {audioFocusChapterId
                      ? 'Crea racconto audio di questo capitolo'
                      : 'Crea racconto audio di tutto il libro'}
                  </span>
                </>
              )}
            </button>
          </div>

          {overviewAudioError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/40 bg-[#2C1A1A] p-3 text-sm font-medium text-[#F5B5B5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{overviewAudioError}</span>
            </div>
          )}

          {overviewAudioSrc && (
            <div className="mt-6 rounded-xl border border-[#33302B] bg-[#252320] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#FAF9F5] sm:text-[15px]">
                  Dialogo audio tra Marco ed Elena
                </p>
                <a
                  href={overviewAudioSrc}
                  download="podcast-del-libro.wav"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#3A3732] bg-[#1F1E1B] px-3 py-1 text-xs font-medium text-[#FAF9F5] hover:bg-[#302D29]"
                >
                  <Download className="h-3.5 w-3.5 text-[#E8A37C]" aria-hidden="true" />
                  <span>Scarica audio (.wav)</span>
                </a>
              </div>
              <audio controls src={overviewAudioSrc} className="mt-3 w-full" />
              {overviewTurns.length > 0 && (
                <div className="mt-4 space-y-2.5 border-t border-[#33302B] pt-4 text-sm leading-relaxed text-[#E2DFD8] sm:text-[15px]">
                  {overviewTurns.map((t, idx) => (
                    <p key={idx}>
                      <strong className="text-[#E8A37C]">{t.speaker}:</strong> {t.line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
