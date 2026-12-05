'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  Save,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  FACT_TYPE_LABELS,
  IDEA_CATEGORY_LABELS,
  type IdeaCategory,
  type IdeaNote,
} from '@/lib/editorial';
import MobileVoiceComposer from './MobileVoiceComposer';

interface IdeaCaptureViewProps {
  ideas: IdeaNote[];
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
  importPanel?: React.ReactNode;
}

const FACT_TYPE_CHOICES: {
  id: IdeaNote['factType'];
  label: string;
}[] = [
  { id: 'fatto_reale', label: 'Accaduto davvero' },
  { id: 'ricordo_personale', label: 'Ricordo personale' },
  { id: 'opinione', label: 'Mia opinione' },
  { id: 'da_verificare', label: 'Da verificare' },
  { id: 'ricostruzione', label: 'Ricostruzione' },
];

const CATEGORY_CHOICES: {
  id: IdeaCategory;
  label: string;
}[] = [
  { id: 'ricordo', label: 'Ricordo' },
  { id: 'episodio', label: 'Episodio o scena' },
  { id: 'persona', label: 'Persona o luogo' },
  { id: 'idea', label: 'Idea per il libro' },
  { id: 'materiale', label: 'Foto o documento' },
  { id: 'da_verificare', label: 'Cosa da verificare' },
];

type FilterTab = 'tutti' | 'fatto_reale' | 'ricordo_personale' | 'opinione' | 'da_verificare';

export default function IdeaCaptureView({
  ideas,
  isLoading,
  errorMessage,
  assistantFeedback,
  onSaveIdea,
  onUpdateIdea,
  onDeleteIdea,
  onTurnIntoChapter,
  onBuildChapterFromIdeas,
  importPanel,
}: IdeaCaptureViewProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<IdeaCategory>('ricordo');
  const [factType, setFactType] =
    useState<IdeaNote['factType']>('fatto_reale');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);

  const [activeFilter, setActiveFilter] = useState<FilterTab>('tutti');
  const [savedBanner, setSavedBanner] = useState(false);

  // Multi-select synthesis ("NotebookLM" multi-source -> 1 chapter)
  const [selectedIdeaIds, setSelectedIdeaIds] = useState<string[]>([]);

  // Inline editing & safe 2-tap delete
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editFactType, setEditFactType] =
    useState<IdeaNote['factType']>('fatto_reale');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSave = async (askAssistant: boolean) => {
    const cleanContent = content.trim();
    if (!cleanContent) return;
    const autoTitle =
      title.trim() ||
      cleanContent.split(/\s+/).slice(0, 6).join(' ') +
        (cleanContent.split(/\s+/).length > 6 ? '...' : '');

    await onSaveIdea(
      {
        title: autoTitle,
        content: cleanContent,
        category,
        factType,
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
    setEditFactType(idea.factType);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (ideaId: string) => {
    const clean = editContent.trim();
    if (!clean) return;
    await onUpdateIdea(ideaId, {
      title: editTitle.trim() || clean.split(/\s+/).slice(0, 6).join(' '),
      content: clean,
      factType: editFactType,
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
    .filter((item) => (activeFilter === 'tutti' ? true : item.factType === activeFilter))
    .slice()
    .reverse();

  return (
    <div className="space-y-5">
      {importPanel}

      {/* Compositore subito visibile in alto: prima parla/scrivi, dettagli facoltativi chiusi */}
      <section className="rounded-2xl border-2 border-[#D6CEBE] bg-white p-4 sm:p-6">
        <h1 className="font-serif text-2xl font-bold text-[#111827] sm:text-3xl">
          Ricordi, Fatti e Idee
        </h1>
        <p className="mt-1 text-[17px] leading-relaxed text-[#374151]">
          Scegli se è un fatto vero o un ricordo, poi tocca <strong>Tocca e Parla</strong> o scrivi qui sotto.
        </p>

        {/* Scelta rapida a 1 tocco (compatta, alta leggibilità AAA) */}
        <div className="mt-4 flex flex-wrap gap-2">
          {FACT_TYPE_CHOICES.map((choice) => {
            const selected = factType === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => setFactType(choice.id)}
                className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 px-3.5 py-2 text-[15px] font-bold transition-colors ${
                  selected
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:border-[#1E3A8A]'
                }`}
              >
                {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{choice.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compositore Voce / Testo SUBITO sopra la piega */}
        <div className="mt-4">
          <MobileVoiceComposer
            id="idea-voice-input"
            value={content}
            onChange={setContent}
            onSubmit={() => void handleSave(true)}
            isSubmitting={isLoading}
            placeholder="Racconta a voce o scrivi qui il ricordo, il fatto o la persona..."
            submitLabel="Salva nel libro"
            showSaveDraftButton
            onSaveDraftOnly={() => void handleSave(false)}
            saveDraftLabel="Salva qui"
          />
        </div>

        {/* Titolo e Argomento facoltativi collassati */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowOptionalDetails((p) => !p)}
            aria-expanded={showOptionalDetails}
            className="inline-flex min-h-[42px] items-center gap-1.5 text-[15px] font-bold text-[#172554]"
          >
            {showOptionalDetails ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Aggiungi titolo breve o categoria (facoltativo)</span>
          </button>

          {showOptionalDetails && (
            <div className="mt-3 space-y-3 rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] p-3.5">
              <div>
                <label
                  htmlFor="idea-title-input"
                  className="mb-1 block text-[15px] font-bold text-[#111827]"
                >
                  Titolo breve
                </label>
                <input
                  id="idea-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Es. Il primo giorno di lavoro nel 1974"
                  className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-white px-3.5 py-2 text-[16px] text-[#111827] placeholder:text-[#4B5563] focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <p className="mb-2 text-[15px] font-bold text-[#111827]">
                  Argomento:
                </p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_CHOICES.map((cat) => {
                    const selected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-[15px] font-bold transition-colors ${
                          selected
                            ? 'border-[#14532D] bg-[#14532D] text-white'
                            : 'border-[#D6CEBE] bg-white text-[#111827] hover:border-[#14532D]'
                        }`}
                      >
                        {cat.id === 'idea' && <Lightbulb className="h-4 w-4" aria-hidden="true" />}
                        {cat.id === 'persona' && <User className="h-4 w-4" aria-hidden="true" />}
                        {cat.id === 'materiale' && <FileText className="h-4 w-4" aria-hidden="true" />}
                        {cat.id === 'da_verificare' && <HelpCircle className="h-4 w-4" aria-hidden="true" />}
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
            className="mt-4 flex items-center gap-2 rounded-2xl border border-[#14532D]/35 bg-[#F0FDF4] px-4 py-3 text-[16px] font-bold text-[#14532D]"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Salvato! Lo trovi subito qui sotto e pronto per i capitoli.</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-2xl border border-[#7C2D12]/35 bg-[#FEF2F2] p-3.5 text-[15px] font-bold text-[#7C2D12]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {assistantFeedback && (
          <div className="mt-4 rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] p-4">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[#1E3A8A]">
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              <span>Nota dell’assistente:</span>
            </div>
            <p className="mt-1.5 text-[16px] leading-relaxed text-[#111827]">
              {assistantFeedback}
            </p>
          </div>
        )}
      </section>

      {/* Elenco appunti salvati con selezione multipla -> Unisci in un capitolo + Modifica + Elimina */}
      <section className="rounded-2xl border-2 border-[#D6CEBE] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#111827] sm:text-2xl">
              I tuoi appunti salvati ({ideas.length})
            </h2>
            {ideas.length > 0 && (
              <p className="mt-0.5 text-[15px] text-[#374151]">
                Spunta più ricordi insieme se vuoi unirli in un unico capitolo.
              </p>
            )}
          </div>

          {selectedIdeaIds.length > 0 && (
            <button
              type="button"
              onClick={() => void handleBuildSelected()}
              disabled={isLoading}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-[#14532D] px-4 py-2.5 text-[16px] font-bold text-white hover:bg-[#0F3F22] disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              )}
              <span>Scrivi capitolo dai {selectedIdeaIds.length} scelti</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              { id: 'tutti', label: 'Tutti' },
              { id: 'fatto_reale', label: 'Accaduti davvero' },
              { id: 'ricordo_personale', label: 'Ricordi personali' },
              { id: 'opinione', label: 'Opinioni' },
              { id: 'da_verificare', label: 'Da verificare' },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`min-h-[44px] rounded-2xl border px-3.5 py-1.5 text-[15px] font-bold transition-colors ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filteredIdeas.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] p-5 text-[16px] text-[#374151]">
            {ideas.length === 0
              ? 'Non hai ancora salvato nessun appunto qui. Racconta il primo qui sopra: resterà sempre ordinato e al sicuro.'
              : 'Nessun appunto in questa categoria al momento.'}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredIdeas.map((idea) => {
              const catLabel = IDEA_CATEGORY_LABELS[idea.category];
              const factLabel = FACT_TYPE_LABELS[idea.factType];
              const isSelected = selectedIdeaIds.includes(idea.id);
              const isEditing = editingId === idea.id;
              const isConfirmingDelete = confirmDeleteId === idea.id;

              return (
                <article
                  key={idea.id}
                  className={`rounded-2xl border-2 p-4 transition-colors ${
                    isSelected
                      ? 'border-[#14532D] bg-[#F0FDF4]'
                      : 'border-[#D6CEBE] bg-[#FAF8F4]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <p className="text-[15px] font-bold text-[#172554]">
                        Modifica appunto
                      </p>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Titolo dell'appunto"
                        className="min-h-[48px] w-full rounded-xl border-2 border-[#D6CEBE] bg-white px-3.5 py-2 text-[16px] font-bold text-[#111827]"
                      />
                      <div className="flex flex-wrap gap-2">
                        {FACT_TYPE_CHOICES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setEditFactType(c.id)}
                            className={`min-h-[42px] rounded-xl border px-3 py-1 text-sm font-bold ${
                              editFactType === c.id
                                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                                : 'border-[#D6CEBE] bg-white text-[#111827]'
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
                        className="w-full rounded-xl border-2 border-[#D6CEBE] bg-white p-3.5 text-[17px] leading-relaxed text-[#111827]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(idea.id)}
                          disabled={!editContent.trim()}
                          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#14532D] px-4 py-2 text-[15px] font-bold text-white disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          <span>Salva modifiche</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[48px] rounded-xl border border-[#9CA3AF] bg-white px-4 py-2 text-[15px] font-bold text-[#111827]"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label={`Seleziona "${idea.title}" per creare un capitolo`}
                            onClick={() => toggleSelectIdea(idea.id)}
                            className={`mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 transition-colors ${
                              isSelected
                                ? 'border-[#14532D] bg-[#14532D] text-white'
                                : 'border-[#9CA3AF] bg-white text-transparent hover:border-[#14532D]'
                            }`}
                          >
                            <Check className="h-5 w-5" aria-hidden="true" />
                          </button>

                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                              <span className="rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-[#172554]">
                                {factLabel}
                              </span>
                              {catLabel !== factLabel && (
                                <span className="rounded-lg border border-[#D6CEBE] bg-white px-2.5 py-1 text-[#111827]">
                                  {catLabel}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-2 font-serif text-xl font-bold text-[#111827]">
                              {idea.title}
                            </h3>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void onTurnIntoChapter(idea)}
                            disabled={isLoading}
                            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 py-2 text-[15px] font-bold text-white hover:bg-[#172554] disabled:opacity-50"
                          >
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                            <span>Scrivi capitolo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditing(idea)}
                            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-[#9CA3AF] bg-white px-3.5 py-2 text-[15px] font-bold text-[#111827] hover:bg-[#F3EFE6]"
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                            <span>Modifica</span>
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteIdea(idea.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[46px] rounded-xl bg-[#7C2D12] px-3.5 py-2 text-[15px] font-bold text-white"
                              >
                                Sì, elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[46px] rounded-xl border border-[#9CA3AF] bg-white px-3.5 py-2 text-[15px] font-bold text-[#111827]"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(idea.id)}
                              aria-label={`Elimina ${idea.title}`}
                              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-[#D6CEBE] bg-white px-3 py-2 text-[15px] font-bold text-[#374151] hover:border-[#7C2D12] hover:text-[#7C2D12]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Elimina</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap text-[17px] leading-[1.65] text-[#111827]">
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
