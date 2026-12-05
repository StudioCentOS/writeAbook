'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Headphones,
  Loader2,
  Lock,
  Mic,
  PenLine,
  PlusCircle,
  Save,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  getChapterWordCount,
  type BookChapter,
  type CoverMotif,
  type CoverProposal,
  type CoverTheme,
  type IdeaNote,
} from '@/lib/editorial';
import BookCoverStudio from './BookCoverStudio';
import MobileVoiceComposer from './MobileVoiceComposer';

export interface AudioOverviewTurn {
  speaker: 'Marco' | 'Elena';
  line: string;
}

export type BookSubTab = 'chapters' | 'cover' | 'audio';

interface BookPreviewViewProps {
  authorName: string;
  bookTitle: string;
  bookSubtitle: string;
  coverTagline: string;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  coverProposals: CoverProposal[];
  chapters: BookChapter[];
  ideas: IdeaNote[];
  activeSubTab: BookSubTab;
  selectedChapterId: string | null;
  isNewChapterBuilderOpen: boolean;
  studyQuestions: string[];
  isGeneratingCovers: boolean;
  isRevisingChapter: boolean;
  isBuildingFullBook: boolean;
  isCreatingChapter: boolean;
  isGeneratingOverviewAudio: boolean;
  overviewAudioSrc: string | null;
  overviewTurns: AudioOverviewTurn[];
  overviewAudioError: string | null;
  errorMessage?: string | null;
  speakingItemId: string | null;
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
  largeTextMode?: boolean;
}

const AI_PRESET_ACTIONS = [
  {
    label: 'Arricchisci e allunga',
    instruction:
      'Arricchisci questo capitolo rendendo la scena più viva e dettagliata, restando fedele a quanto raccontato dall’autore.',
  },
  {
    label: 'Rendi più semplice',
    instruction:
      'Riscrivi questo capitolo con frasi più brevi, parole semplici e ancora più chiare da leggere.',
  },
  {
    label: 'Più caldo e intimo',
    instruction:
      'Rendi il tono ancora più caldo, umano e personale, come se l’autore parlasse a una persona cara.',
  },
];

export default function BookPreviewView({
  authorName,
  bookTitle,
  bookSubtitle,
  coverTagline,
  coverTheme,
  coverMotif,
  coverProposals,
  chapters,
  ideas,
  activeSubTab,
  selectedChapterId,
  isNewChapterBuilderOpen,
  studyQuestions,
  isGeneratingCovers,
  isRevisingChapter,
  isBuildingFullBook,
  isCreatingChapter,
  isGeneratingOverviewAudio,
  overviewAudioSrc,
  overviewTurns,
  overviewAudioError,
  errorMessage,
  speakingItemId,
  onChangeSubTab,
  onSelectChapter,
  onToggleNewChapterBuilder,
  onChangeCoverFields,
  onRequestCoverProposals,
  onApplyCoverProposal,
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
  largeTextMode = false,
}: BookPreviewViewProps) {
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const selectedById = selectedChapterId
    ? sortedChapters.findIndex((c) => c.id === selectedChapterId)
    : -1;
  const safeIndex = selectedById >= 0 ? selectedById : 0;
  const activeChapter = sortedChapters[safeIndex] ?? null;
  const approvedCount = sortedChapters.filter((c) => c.status === 'approvata').length;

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
    <div className="space-y-4">
      {/* Intestazione compatta + 3 sotto-schede (Capitoli SEMPRE per primo!) */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-serif text-xl font-bold text-[#292524] sm:text-2xl">
              Il Mio Libro
            </h1>
            <p className="mt-1 text-sm text-[#57534E] sm:text-[15px]">
              {sortedChapters.length > 0
                ? `${sortedChapters.length} ${sortedChapters.length === 1 ? 'capitolo' : 'capitoli'} · ${approvedCount} ${approvedCount === 1 ? 'confermato' : 'confermati'} da te.`
                : 'Qui crei, leggi, modifichi e ascolti tutti i capitoli del tuo libro.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Sezioni de Il Mio Libro"
            className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#EFEAE0] p-1 sm:flex sm:flex-wrap"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'chapters'}
              onClick={() => onChangeSubTab('chapters')}
              className={`min-h-[40px] whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors sm:px-4 ${
                activeSubTab === 'chapters'
                  ? 'bg-[#2B4C7E] text-[#FCFBF7]'
                  : 'text-[#292524] hover:bg-[#FCFBF7]/70'
              }`}
            >
              Capitoli ({sortedChapters.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'cover'}
              onClick={() => onChangeSubTab('cover')}
              className={`min-h-[40px] whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors sm:px-4 ${
                activeSubTab === 'cover'
                  ? 'bg-[#2B4C7E] text-[#FCFBF7]'
                  : 'text-[#292524] hover:bg-[#FCFBF7]/70'
              }`}
            >
              Copertina
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'audio'}
              onClick={() => onChangeSubTab('audio')}
              className={`min-h-[40px] whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors sm:px-4 ${
                activeSubTab === 'audio'
                  ? 'bg-[#2B4C7E] text-[#FCFBF7]'
                  : 'text-[#292524] hover:bg-[#FCFBF7]/70'
              }`}
            >
              Audio
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-semibold text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}
      </section>

      {/* SOTTO-SCHEDA 1 (DEFAULT): CAPITOLI */}
      {activeSubTab === 'chapters' && (
        <div className="space-y-4">
          {/* Barra azioni principali capitoli */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleNewChapterBuilder(!isNewChapterBuilderOpen)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#245039] sm:text-[15px]"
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
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#2B4C7E] transition-colors hover:bg-[#EDF2F8] disabled:opacity-50 sm:text-[15px]"
            >
              {isBuildingFullBook ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Metto insieme il libro...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Aggiorna tutto dai ricordi</span>
                </>
              )}
            </button>
          </div>

          {/* Creatore guidato Nuovo Capitolo (con voce + ricordi multipli) */}
          {isNewChapterBuilderOpen && (
            <section className="rounded-2xl border border-[#2F6649]/35 bg-[#FCFBF7] p-4 sm:p-5">
              <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
                Crea un nuovo capitolo
              </h2>
              <p className="mt-1 text-sm text-[#57534E] sm:text-[15px]">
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
                    className="min-h-[44px] w-full rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-3.5 py-2 text-sm text-[#292524] placeholder:text-[#78716C] focus:border-[#2B4C7E] focus:bg-[#FCFBF7] sm:text-[15px]"
                  />
                </div>

                {ideas.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-sm font-semibold text-[#292524]">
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
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
                              checked
                                ? 'border-[#2F6649] bg-[#2F6649] text-[#FCFBF7]'
                                : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524] hover:border-[#2F6649]'
                            }`}
                          >
                            {checked && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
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
                    isCreatingChapter ? 'Scrivo capitolo...' : 'Scrivi capitolo con AI'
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
            <section className="rounded-2xl border border-dashed border-[#D8CFC0] bg-[#FCFBF7] p-6 text-center sm:p-8">
              <BookOpen className="mx-auto h-9 w-9 text-[#2B4C7E]" aria-hidden="true" />
              <h2 className="mt-3 font-serif text-xl font-bold text-[#292524]">
                Il tuo libro aspetta il primo capitolo
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
                Premi <strong>Scrivi nuovo capitolo</strong> qui sopra oppure racconta il tuo primo ricordo in <strong>Parla</strong>.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleNewChapterBuilder(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2F6649] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039] sm:text-[15px]"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Scrivi primo capitolo qui</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToTalk}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#1E3A63] sm:text-[15px]"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Racconta in Parla</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Indice dei capitoli */}
              <aside className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 lg:col-span-4">
                <h2 className="font-serif text-lg font-bold text-[#292524]">
                  Indice dei capitoli
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  Tocca un capitolo per leggerlo o modificarlo.
                </p>
                <ol className="mt-3 space-y-2">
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
                          }}
                          className={`flex min-h-[52px] w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                            isSelected
                              ? 'border-[#2B4C7E] bg-[#EDF2F8]'
                              : 'border-[#E2DACB] bg-[#F6F2EA] hover:bg-[#FCFBF7]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#2B4C7E]">
                              Capitolo {chapter.order}
                            </p>
                            <p className="mt-0.5 font-serif text-[15px] font-bold text-[#292524]">
                              {chapter.title}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-[#57534E]">
                              {BOOK_CHAPTER_STATUS_LABELS[chapter.status]}
                            </p>
                          </div>
                          {isApproved && (
                            <CheckCircle2
                              className="mt-1 h-4 w-4 shrink-0 text-[#2F6649]"
                              aria-label="Approvato"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </aside>

              {/* Lettore & Editor del capitolo selezionato */}
              {activeChapter && (
                <article className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-6 lg:col-span-8">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DACB] pb-4">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#2B4C7E]">
                        Capitolo {activeChapter.order} di {sortedChapters.length}
                      </span>
                      <h2 className="mt-1 font-serif text-xl font-bold text-[#292524] sm:text-2xl">
                        {activeChapter.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#57534E] tabular-nums">
                        Stato: {BOOK_CHAPTER_STATUS_LABELS[activeChapter.status]} · {getChapterWordCount(activeChapter.content)} parole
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
                        className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                          speakingItemId === activeChapter.id
                            ? 'border-[#2B4C7E] bg-[#EDF2F8] text-[#2B4C7E]'
                            : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524] hover:bg-[#EFEAE0]'
                        }`}
                      >
                        <Volume2 className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
                        <span>
                          {speakingItemId === activeChapter.id
                            ? 'Ferma voce'
                            : 'Ascolta pagina'}
                        </span>
                      </button>

                      {activeChapter.status !== 'approvata' && (
                        <button
                          type="button"
                          onClick={() =>
                            manualEditingId === activeChapter.id
                              ? setManualEditingId(null)
                              : handleStartManualEdit(activeChapter)
                          }
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#F6F2EA]"
                        >
                          <PenLine className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
                          <span>
                            {manualEditingId === activeChapter.id
                              ? 'Chiudi editor'
                              : 'Modifica testo'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Modifica diretta titolo e testo (senza passare per forza dall'AI) */}
                  {manualEditingId === activeChapter.id ? (
                    <div className="mt-4 space-y-3.5 rounded-2xl border border-[#2B4C7E]/30 bg-[#F6F2EA] p-4">
                      <p className="text-sm font-semibold text-[#2B4C7E]">
                        Modifica liberamente titolo e testo del capitolo
                      </p>
                      <div>
                        <label
                          htmlFor="manual-chapter-title"
                          className="mb-1 block text-sm font-semibold text-[#292524]"
                        >
                          Titolo
                        </label>
                        <input
                          id="manual-chapter-title"
                          type="text"
                          value={manualTitle}
                          onChange={(e) => setManualTitle(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-base font-bold text-[#292524]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="manual-chapter-summary"
                          className="mb-1 block text-sm font-semibold text-[#292524]"
                        >
                          Riassunto breve (facoltativo)
                        </label>
                        <input
                          id="manual-chapter-summary"
                          type="text"
                          value={manualSummary}
                          onChange={(e) => setManualSummary(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-sm text-[#292524] sm:text-[15px]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="manual-chapter-content"
                          className="mb-1 block text-sm font-semibold text-[#292524]"
                        >
                          Testo del capitolo
                        </label>
                        <textarea
                          id="manual-chapter-content"
                          rows={10}
                          value={manualContent}
                          onChange={(e) => setManualContent(e.target.value)}
                          className="w-full rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] p-3.5 font-serif text-base leading-[1.75] text-[#292524]"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveManualEdit(activeChapter.id)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039]"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          <span>Salva modifiche</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setManualEditingId(null)}
                          className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#292524]"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {activeChapter.summary && (
                        <p className="mt-4 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] px-4 py-3 text-sm italic leading-relaxed text-[#57534E] sm:text-[15px]">
                          In breve: {activeChapter.summary}
                        </p>
                      )}

                      <div
                        className={`mt-4 space-y-4 font-serif leading-[1.8] text-[#292524] ${
                          largeTextMode
                            ? 'text-[18px] sm:text-[19px]'
                            : 'text-base sm:text-[17px]'
                        }`}
                      >
                        {activeChapter.content ? (
                          activeChapter.content.split(/\n{2,}/).map((paragraph, pIdx) => (
                            <p key={pIdx} className="whitespace-pre-wrap">
                              {paragraph}
                            </p>
                          ))
                        ) : (
                          <p className="text-[15px] italic text-[#57534E]">
                            Questo capitolo è ancora vuoto. Tocca <strong>Modifica testo</strong> o chiedi all’assistente qui sotto di scriverlo dai tuoi ricordi.
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* Dettagli mancanti da chiarire con risposta rapida integrata */}
                  {activeChapter.missingDetails.length > 0 &&
                    activeChapter.status !== 'approvata' && (
                      <div className="mt-5 rounded-2xl border border-[#8C3B24]/25 bg-[#FAF0EC] p-4">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle
                            className="mt-0.5 h-5 w-5 shrink-0 text-[#8C3B24]"
                            aria-hidden="true"
                          />
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-[#8C3B24] sm:text-[15px]">
                              Dettagli che non ho inventato (puoi rispondere subito qui):
                            </p>
                            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-[#292524] sm:text-[15px]">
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

                  {/* Domande guida di approfondimento se presenti */}
                  {studyQuestions.length > 0 && activeChapter.status !== 'approvata' && (
                    <div className="mt-4 rounded-2xl border border-[#2B4C7E]/20 bg-[#EDF2F8] p-4">
                      <p className="text-sm font-semibold text-[#2B4C7E]">
                        Spunti facoltativi per arricchire questo capitolo (tocca per rispondere):
                      </p>
                      <div className="mt-2 flex flex-col gap-2">
                        {studyQuestions.map((q, qIdx) => (
                          <button
                            key={qIdx}
                            type="button"
                            onClick={() => {
                              setAiEditingId(activeChapter.id);
                              setRevisionNote(`Risposta alla domanda "${q}": `);
                            }}
                            className="min-h-[42px] rounded-xl border border-[#2B4C7E]/25 bg-[#FCFBF7] px-3.5 py-2 text-left text-sm font-medium text-[#292524] hover:border-[#2B4C7E]"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Barra inferiore: Approva / Chiedi all'AI / Elimina / Frecce */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2DACB] pt-4">
                    {activeChapter.status === 'approvata' ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#2F6649]/25 bg-[#EDF5F0] px-3.5 py-1.5 text-sm font-semibold text-[#2F6649]">
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          <span>Approvato e protetto</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onUnlockChapter(activeChapter.id)}
                          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#F6F2EA]"
                        >
                          <Unlock className="h-4 w-4" aria-hidden="true" />
                          <span>Sblocca per modificare</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onApproveChapter(activeChapter.id)}
                          disabled={!activeChapter.content.trim()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039] disabled:opacity-50"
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
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#2B4C7E]/30 bg-[#EDF2F8] px-3.5 py-2 text-sm font-semibold text-[#2B4C7E] hover:bg-[#E1EAF5]"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                          <span>Migliora con AI</span>
                        </button>

                        {confirmDeleteId === activeChapter.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteChapter(activeChapter.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[44px] rounded-xl bg-[#8C3B24] px-3.5 py-2 text-sm font-semibold text-[#FCFBF7]"
                            >
                              Sì, elimina capitolo
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-sm font-semibold text-[#292524]"
                            >
                              Annulla
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(activeChapter.id)}
                            aria-label={`Elimina capitolo ${activeChapter.title}`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-3.5 py-2 text-sm font-semibold text-[#57534E] hover:border-[#8C3B24] hover:text-[#8C3B24]"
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
                            title="Sposta capitolo prima"
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#F6F2EA] disabled:opacity-40"
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                            <span>Su</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onMoveChapter(activeChapter.id, 'down')}
                            disabled={safeIndex >= sortedChapters.length - 1}
                            aria-label={`Sposta dopo nell'indice ${activeChapter.title}`}
                            title="Sposta capitolo dopo"
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#F6F2EA] disabled:opacity-40"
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
                        className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] text-[#292524] hover:bg-[#F6F2EA] disabled:opacity-40"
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
                        className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] text-[#292524] hover:bg-[#F6F2EA] disabled:opacity-40"
                      >
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Pannello migliora con AI (1 tocco o istruzione libera) */}
                  {aiEditingId === activeChapter.id && (
                    <div className="mt-4 space-y-3 rounded-2xl border border-[#2B4C7E]/30 bg-[#F6F2EA] p-4">
                      <p className="text-sm font-semibold text-[#292524]">
                        Scegli un miglioramento veloce oppure scrivimi tu cosa cambiare:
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
                            className="min-h-[40px] rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8] disabled:opacity-50"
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
                          isRevisingChapter ? 'Riscrivo...' : 'Applica modifica AI'
                        }
                        largeTextMode={largeTextMode}
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setAiEditingId(null)}
                          className="min-h-[42px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-4 py-1.5 text-sm font-semibold text-[#292524]"
                        >
                          Chiudi senza modificare
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )}
            </div>
          )}
        </div>
      )}

      {/* SOTTO-SCHEDA 2: COPERTINA */}
      {activeSubTab === 'cover' && (
        <BookCoverStudio
          authorName={authorName}
          title={bookTitle}
          subtitle={bookSubtitle}
          tagline={coverTagline}
          coverTheme={coverTheme}
          coverMotif={coverMotif}
          coverProposals={coverProposals}
          isGeneratingCovers={isGeneratingCovers}
          onChangeCoverFields={onChangeCoverFields}
          onRequestCoverProposals={onRequestCoverProposals}
          onApplyCoverProposal={onApplyCoverProposal}
        />
      )}

      {/* SOTTO-SCHEDA 3: RACCONTO AUDIO (2 VOCI) */}
      {activeSubTab === 'audio' && (
        <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
          <h2 className="font-serif text-xl font-bold text-[#292524]">
            Racconto Audio del tuo libro (2 voci)
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
            Scegli se ascoltare una chiacchierata su <strong>tutto il libro</strong> oppure su <strong>un singolo capitolo</strong>.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAudioFocusChapterId('')}
              className={`min-h-[42px] rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                audioFocusChapterId === ''
                  ? 'border-[#2B4C7E] bg-[#2B4C7E] text-[#FCFBF7]'
                  : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524]'
              }`}
            >
              Tutto il libro
            </button>
            {sortedChapters.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setAudioFocusChapterId(c.id)}
                className={`min-h-[42px] rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  audioFocusChapterId === c.id
                    ? 'border-[#2B4C7E] bg-[#2B4C7E] text-[#FCFBF7]'
                    : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524]'
                }`}
              >
                Cap. {c.order}: {c.title}
              </button>
            ))}
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() =>
                void onGenerateOverviewAudio(audioFocusChapterId || undefined)
              }
              disabled={
                isGeneratingOverviewAudio ||
                (ideas.length === 0 && sortedChapters.length === 0)
              }
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E3A63] disabled:opacity-50 sm:text-[15px]"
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
                      ? 'Ascolta racconto su questo capitolo'
                      : 'Ascolta racconto su tutto il libro'}
                  </span>
                </>
              )}
            </button>
          </div>

          {overviewAudioError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-semibold text-[#8C3B24]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{overviewAudioError}</span>
            </div>
          )}

          {overviewAudioSrc && (
            <div className="mt-4 rounded-2xl border border-[#E2DACB] bg-[#F6F2EA] p-4">
              <p className="text-sm font-semibold text-[#2B4C7E] sm:text-[15px]">
                Dialogo audio tra Marco ed Elena:
              </p>
              <audio controls src={overviewAudioSrc} className="mt-2.5 w-full" />
              {overviewTurns.length > 0 && (
                <div className="mt-3.5 space-y-2 border-t border-[#E2DACB] pt-3 text-sm leading-relaxed text-[#292524] sm:text-[15px]">
                  {overviewTurns.map((t, idx) => (
                    <p key={idx}>
                      <strong className="text-[#2B4C7E]">{t.speaker}:</strong> {t.line}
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
