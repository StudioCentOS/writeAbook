'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Edit3,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  Save,
  Sparkles,
  Target,
  Trash2,
  User,
} from 'lucide-react';
import {
  IDEA_CATEGORY_LABELS,
  getDisplayBookTitle,
  type IdeaCategory,
  type IdeaNote,
  type ProjectRegistry,
} from '@/lib/editorial';
import MobileVoiceComposer from './MobileVoiceComposer';

interface IdeaCaptureViewProps {
  ideas: IdeaNote[];
  registry?: ProjectRegistry;
  isLoading: boolean;
  errorMessage: string | null;
  assistantFeedback: string | null;
  onSaveIdea: (
    idea: Omit<IdeaNote, 'id' | 'createdAt'>,
    askAssistant: boolean
  ) => Promise<void>;
  onUpdateIdea: (
    ideaId: string,
    patch: {
      title?: string;
      content?: string;
      factType?: IdeaNote['factType'];
      category?: IdeaCategory;
    }
  ) => Promise<void>;
  onDeleteIdea: (id: string) => void;
  onTurnIntoChapter: (idea: IdeaNote) => Promise<void>;
  onBuildChapterFromIdeas: (ideaIds: string[]) => Promise<void>;
  onUpdateBookPurpose?: (patch: {
    bookWorkingTitle?: string;
    bookConcept?: string;
    bookMeaning?: string;
    writingGoals?: string;
    targetReaders?: string;
  }) => Promise<void>;
  onOpenPhotoMemory?: () => void;
  importPanel?: React.ReactNode;
  largeTextMode?: boolean;
}

const CATEGORY_CHOICES: {
  id: IdeaCategory;
  label: string;
}[] = [
  { id: 'ricordo', label: 'Ricordo di vita' },
  { id: 'episodio', label: 'Episodio o scena' },
  { id: 'persona', label: 'Persona o luogo' },
  { id: 'idea', label: 'Idea o scopo' },
  { id: 'materiale', label: 'Lettera o documento' },
  { id: 'da_verificare', label: 'Da controllare' },
];

type SimpleFilterTab = 'tutti' | 'ricordo' | 'episodio' | 'persona' | 'idea' | 'da_verificare';

export default function IdeaCaptureView({
  ideas,
  registry,
  isLoading,
  errorMessage,
  assistantFeedback,
  onSaveIdea,
  onUpdateIdea,
  onDeleteIdea,
  onTurnIntoChapter,
  onBuildChapterFromIdeas,
  onUpdateBookPurpose,
  onOpenPhotoMemory,
  importPanel,
  largeTextMode = false,
}: IdeaCaptureViewProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<IdeaCategory>('ricordo');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  const [activeFilter, setActiveFilter] = useState<SimpleFilterTab>('tutti');
  const [savedBanner, setSavedBanner] = useState(false);
  const [selectedIdeaIds, setSelectedIdeaIds] = useState<string[]>([]);

  // Scopo & Obiettivi inline editing
  const [isEditingPurpose, setIsEditingPurpose] = useState(false);
  const [purposeTitle, setPurposeTitle] = useState(registry?.bookWorkingTitle || '');
  const [purposeMeaning, setPurposeMeaning] = useState(registry?.bookMeaning || '');
  const [purposeGoals, setPurposeGoals] = useState(registry?.writingGoals || '');
  const [purposeReaders, setPurposeReaders] = useState(registry?.targetReaders || '');
  const [purposeConcept, setPurposeConcept] = useState(registry?.bookConcept || '');

  // Note inline edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<IdeaCategory>('ricordo');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openPurposeEditor = () => {
    setPurposeTitle(registry?.bookWorkingTitle || '');
    setPurposeMeaning(registry?.bookMeaning || '');
    setPurposeGoals(registry?.writingGoals || '');
    setPurposeReaders(registry?.targetReaders || '');
    setPurposeConcept(registry?.bookConcept || '');
    setIsEditingPurpose(true);
  };

  const handleSavePurpose = async () => {
    if (!onUpdateBookPurpose) {
      setIsEditingPurpose(false);
      return;
    }
    await onUpdateBookPurpose({
      bookWorkingTitle: purposeTitle.trim(),
      bookMeaning: purposeMeaning.trim(),
      writingGoals: purposeGoals.trim(),
      targetReaders: purposeReaders.trim(),
      bookConcept: purposeConcept.trim(),
    });
    setIsEditingPurpose(false);
  };

  const handleSave = async (askAssistant: boolean) => {
    const cleanContent = content.trim();
    if (!cleanContent) return;
    const autoTitle =
      title.trim() ||
      cleanContent.split(/\s+/).slice(0, 6).join(' ') +
        (cleanContent.split(/\s+/).length > 6 ? '...' : '');

    // Classificazione predefinita sicura dietro le quinte senza appesantire l'autore
    const inferredFactType: IdeaNote['factType'] =
      category === 'da_verificare'
        ? 'da_verificare'
        : category === 'idea'
          ? 'opinione'
          : 'ricordo_personale';

    await onSaveIdea(
      {
        title: autoTitle,
        content: cleanContent,
        category,
        factType: inferredFactType,
      },
      askAssistant
    );
    setTitle('');
    setContent('');
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 3200);
  };

  const toggleSelectIdea = (id: string) => {
    setSelectedIdeaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const startEditing = (idea: IdeaNote) => {
    setEditingId(idea.id);
    setEditTitle(idea.title);
    setEditContent(idea.content);
    setEditCategory(idea.category);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (ideaId: string) => {
    const clean = editContent.trim();
    if (!clean) return;
    await onUpdateIdea(ideaId, {
      title: editTitle.trim() || clean.split(/\s+/).slice(0, 6).join(' '),
      content: clean,
      category: editCategory,
    });
    setEditingId(null);
  };

  const handleBuildSelected = async () => {
    if (selectedIdeaIds.length === 0) return;
    const ids = [...selectedIdeaIds];
    setSelectedIdeaIds([]);
    await onBuildChapterFromIdeas(ids);
  };

  const filteredIdeas = ideas
    .filter((item) => (activeFilter === 'tutti' ? true : item.category === activeFilter))
    .slice()
    .reverse();

  const hasAnyPurposeInfo = Boolean(
    registry?.bookMeaning?.trim() ||
      registry?.writingGoals?.trim() ||
      registry?.targetReaders?.trim() ||
      registry?.bookConcept?.trim()
  );

  return (
    <div className="space-y-5">
      {/* 1. Scheda Scopo e Obiettivi organizzati automaticamente */}
      <section className="rounded-2xl border border-[#767066] bg-[#EFE9DE] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Target className="mt-1 h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#4E4B45]">
                Organizzato automaticamente dalle tue parole
              </p>
              <h1 className="mt-0.5 font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413] sm:text-[28px]">
                Scopo e Obiettivi · {getDisplayBookTitle(registry?.bookWorkingTitle)}
              </h1>
            </div>
          </div>

          {onUpdateBookPurpose && !isEditingPurpose && (
            <button
              type="button"
              onClick={openPurposeEditor}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-medium text-[#141413] hover:border-[#7E3A1B] sm:text-sm"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />
              <span>Aggiorna scopo</span>
            </button>
          )}
        </div>

        {isEditingPurpose ? (
          <div className="mt-4 space-y-3 rounded-xl border border-[#767066] bg-[#FFFFFF] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="purpose-title" className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm">
                  Titolo provvisorio del libro
                </label>
                <input
                  id="purpose-title"
                  type="text"
                  value={purposeTitle}
                  onChange={(e) => setPurposeTitle(e.target.value)}
                  placeholder="Es. I miei ricordi di una vita"
                  className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm text-[#141413]"
                />
              </div>
              <div>
                <label htmlFor="purpose-readers" className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm">
                  A chi lo dedichi / Lettori
                </label>
                <input
                  id="purpose-readers"
                  type="text"
                  value={purposeReaders}
                  onChange={(e) => setPurposeReaders(e.target.value)}
                  placeholder="Es. Ai miei figli, ai nipoti e agli amici"
                  className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm text-[#141413]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="purpose-meaning" className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm">
                Perché scrivi questo libro (Scopo)
              </label>
              <input
                id="purpose-meaning"
                type="text"
                value={purposeMeaning}
                onChange={(e) => setPurposeMeaning(e.target.value)}
                placeholder="Es. Lasciare viva la memoria della nostra famiglia"
                className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm text-[#141413]"
              />
            </div>

            <div>
              <label htmlFor="purpose-goals" className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm">
                Cosa vuoi realizzare (Obiettivo)
              </label>
              <input
                id="purpose-goals"
                type="text"
                value={purposeGoals}
                onChange={(e) => setPurposeGoals(e.target.value)}
                placeholder="Es. Stampare 10 copie da regalare a Natale"
                className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm text-[#141413]"
              />
            </div>

            <div>
              <label htmlFor="purpose-concept" className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm">
                Di cosa parla in breve
              </label>
              <textarea
                id="purpose-concept"
                rows={2}
                value={purposeConcept}
                onChange={(e) => setPurposeConcept(e.target.value)}
                placeholder="Una breve sintesi del racconto..."
                className="w-full rounded-xl border border-[#767066] bg-[#FAF9F5] p-3 text-sm text-[#141413]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSavePurpose()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#8A431F]"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Salva scopo</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditingPurpose(false)}
                className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-4 py-1.5 text-sm font-medium text-[#141413]"
              >
                Annulla
              </button>
            </div>
          </div>
        ) : hasAnyPurposeInfo ? (
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {registry?.bookMeaning && (
              <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#6E3418]">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Scopo del libro</span>
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#141413]">
                  {registry.bookMeaning}
                </dd>
              </div>
            )}
            {registry?.writingGoals && (
              <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#6E3418]">
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Obiettivo</span>
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#141413]">
                  {registry.writingGoals}
                </dd>
              </div>
            )}
            {registry?.targetReaders && (
              <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4E4B45]">
                  A chi è dedicato
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#141413]">
                  {registry.targetReaders}
                </dd>
              </div>
            )}
            {registry?.bookConcept && (
              <div className="rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4E4B45]">
                  Idea centrale
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#141413]">
                  {registry.bookConcept}
                </dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-2.5 text-sm leading-relaxed text-[#3D3D3A]">
            Mentre racconti o lasci note veloci a voce, qui compaiono in automatico il perché del libro, i destinatari e i tuoi obiettivi.
          </p>
        )}
      </section>

      {/* 2. Prendi Nota Veloce (vocale o testo, ZERO classificazioni obbligatorie) */}
      <section className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413] sm:text-[28px]">
              Prendi Nota Veloce
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#4E4B45] sm:text-[15px]">
              Ti è venuto in mente un ricordo, un nome o una frase bella? Tocca <strong className="text-[#141413]">Parla</strong> o scrivi subito qui: poi li sistemo io nei capitoli.
            </p>
          </div>
          {onOpenPhotoMemory && (
            <button
              type="button"
              onClick={onOpenPhotoMemory}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#7E3A1B]/35 bg-[#FAF2EE] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#F5E7E0]"
            >
              <Camera className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
              <span>Racconta da una foto</span>
            </button>
          )}
        </div>

        <div className="mt-4">
          <MobileVoiceComposer
            id="idea-voice-input"
            value={content}
            onChange={setContent}
            onSubmit={() => void handleSave(true)}
            isSubmitting={isLoading}
            placeholder="Racconta a voce o scrivi un appunto veloce..."
            submitLabel="Salva e Sistema nel Libro"
            showSaveDraftButton
            onSaveDraftOnly={() => void handleSave(false)}
            saveDraftLabel="Salva subito"
            largeTextMode={largeTextMode}
          />
        </div>

        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowOptionalDetails((p) => !p)}
            aria-expanded={showOptionalDetails}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-[#6E3418] hover:text-[#141413] sm:text-sm"
          >
            {showOptionalDetails ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Titolo o tipo di appunto (facoltativo)</span>
          </button>

          {showOptionalDetails && (
            <div className="mt-2.5 space-y-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
              <div>
                <label
                  htmlFor="idea-title-input"
                  className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm"
                >
                  Titolo breve
                </label>
                <input
                  id="idea-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Es. Il primo giorno di lavoro nel 1974"
                  className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm text-[#141413] placeholder:text-[#4E4B45] focus:border-[#7E3A1B] focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-[#141413] sm:text-sm">
                  Che tipo di appunto è?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_CHOICES.map((cat) => {
                    const selected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                            : 'border-[#767066] bg-[#FFFFFF] text-[#141413] hover:border-[#7E3A1B]'
                        }`}
                      >
                        {cat.id === 'idea' && <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cat.id === 'persona' && <User className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cat.id === 'materiale' && <FileText className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cat.id === 'da_verificare' && <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {savedBanner && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] px-3.5 py-2.5 text-sm font-medium text-[#1F5130]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nota salvata! La trovi subito qui sotto.</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {assistantFeedback && (
          <div className="mt-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6E3418] sm:text-sm">
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              <span>Nota dell’assistente:</span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-[#3D3D3A]">
              {assistantFeedback}
            </p>
          </div>
        )}
      </section>

      {importPanel}

      {/* 3. Elenco appunti salvati organizzati per tema */}
      <section className="rounded-2xl border border-[#767066] bg-[#F5F0E8] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413] sm:text-2xl">
              I tuoi appunti salvati (<span className="font-mono text-lg tabular-nums">{ideas.length}</span>)
            </h2>
            {ideas.length > 0 && (
              <p className="mt-0.5 text-xs text-[#4E4B45] sm:text-sm">
                Tocca <strong className="text-[#141413]">Trasforma in capitolo</strong> su un appunto oppure spuntane diversi per unirli.
              </p>
            )}
          </div>

          {selectedIdeaIds.length > 0 && (
            <button
              type="button"
              onClick={() => void handleBuildSelected()}
              disabled={isLoading}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Unisci i {selectedIdeaIds.length} scelti in un capitolo</span>
            </button>
          )}
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'tutti', label: 'Tutti' },
              { id: 'ricordo', label: 'Ricordi di vita' },
              { id: 'episodio', label: 'Episodi e scene' },
              { id: 'persona', label: 'Persone e luoghi' },
              { id: 'idea', label: 'Idee e scopo' },
              { id: 'da_verificare', label: 'Da controllare' },
            ] as { id: SimpleFilterTab; label: string }[]
          ).map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`min-h-[44px] rounded-xl border px-3 py-1 text-xs font-medium transition-colors sm:text-sm ${
                  active
                    ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                    : 'border-[#767066] bg-[#FFFFFF] text-[#3D3D3A] hover:border-[#7E3A1B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filteredIdeas.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#767066] bg-[#FFFFFF] p-5 text-sm text-[#4E4B45]">
            {ideas.length === 0
              ? 'Non hai ancora salvato nessun appunto qui. Racconta il primo qui sopra a voce o scrivendo.'
              : 'Nessun appunto in questa sezione al momento.'}
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {filteredIdeas.map((idea) => {
              const catLabel = IDEA_CATEGORY_LABELS[idea.category];
              const isSelected = selectedIdeaIds.includes(idea.id);
              const isEditing = editingId === idea.id;
              const isConfirmingDelete = confirmDeleteId === idea.id;

              return (
                <article
                  key={idea.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[#7E3A1B] bg-[#FFFDF9]'
                      : 'border-[#767066] bg-[#FFFFFF]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <p className="text-xs font-medium text-[#6E3418]">
                        Modifica appunto
                      </p>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Titolo dell'appunto"
                        className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm font-medium text-[#141413]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {CATEGORY_CHOICES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setEditCategory(c.id)}
                            className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              editCategory === c.id
                                ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                                : 'border-[#767066] bg-[#FAF9F5] text-[#141413]'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={4}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        aria-label="Testo dell'appunto"
                        className="w-full rounded-xl border border-[#767066] bg-[#FAF9F5] p-3 text-sm leading-relaxed text-[#141413] sm:text-[15px]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(idea.id)}
                          disabled={!editContent.trim()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-3.5 py-1.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          <span>Salva</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413]"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label={`Seleziona "${idea.title}" per creare un capitolo`}
                            onClick={() => toggleSelectIdea(idea.id)}
                            className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              isSelected
                                ? 'border-[#7E3A1B] bg-[#7E3A1B] text-[#FFFFFF]'
                                : 'border-[#767066] bg-[#FAF9F5] text-transparent hover:border-[#7E3A1B]'
                            }`}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <div className="min-w-0">
                            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                              {catLabel}
                            </p>
                            <h3 className="mt-0.5 font-serif text-lg font-medium text-[#141413]">
                              {idea.title}
                            </h3>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onTurnIntoChapter(idea)}
                            disabled={isLoading}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#181715] px-3 py-1 text-xs font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-50"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />
                            <span>Trasforma in capitolo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditing(idea)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Modifica</span>
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteIdea(idea.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[44px] rounded-lg bg-[#8F2D2D] px-2.5 py-1 text-xs font-semibold text-[#FFFFFF]"
                              >
                                Elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#141413]"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(idea.id)}
                              aria-label={`Elimina ${idea.title}`}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#4E4B45] hover:border-[#8F2D2D] hover:text-[#8F2D2D]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Elimina</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <p
                        className={`mt-2.5 whitespace-pre-wrap leading-relaxed text-[#3D3D3A] ${
                          largeTextMode ? 'text-base sm:text-[17px]' : 'text-sm sm:text-[15px]'
                        }`}
                      >
                        {idea.content}
                      </p>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
