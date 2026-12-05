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

  const [selectedIdeaIds, setSelectedIdeaIds] = useState<string[]>([]);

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
    <div className="space-y-4 sm:space-y-5">
      {importPanel}

      {/* Compositore compatto */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <h1 className="font-serif text-xl font-semibold text-[#292524] sm:text-2xl">
          Ricordi, Fatti e Idee
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
          Scegli il tipo di appunto, poi tocca <strong>Parla</strong> o scrivi qui sotto.
        </p>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {FACT_TYPE_CHOICES.map((choice) => {
            const selected = factType === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => setFactType(choice.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  selected
                    ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                    : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524] hover:border-[#2B4C7E]'
                }`}
              >
                {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span>{choice.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3.5">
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

        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setShowOptionalDetails((p) => !p)}
            aria-expanded={showOptionalDetails}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#2B4C7E] sm:text-sm"
          >
            {showOptionalDetails ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Titolo breve o categoria (facoltativo)</span>
          </button>

          {showOptionalDetails && (
            <div className="mt-2.5 space-y-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
              <div>
                <label
                  htmlFor="idea-title-input"
                  className="mb-1 block text-xs font-semibold text-[#292524] sm:text-sm"
                >
                  Titolo breve
                </label>
                <input
                  id="idea-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Es. Il primo giorno di lavoro nel 1974"
                  className="min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-white px-3 py-1.5 text-sm text-[#292524] placeholder:text-[#78716C] focus:border-[#2B4C7E]"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#292524] sm:text-sm">
                  Argomento:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_CHOICES.map((cat) => {
                    const selected = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#2F6649] bg-[#2F6649] text-white'
                            : 'border-[#D8CFC0] bg-white text-[#292524] hover:border-[#2F6649]'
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
            className="mt-3 flex items-center gap-2 rounded-xl border border-[#2F6649]/30 bg-[#EDF5F0] px-3.5 py-2.5 text-sm font-semibold text-[#2F6649]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Salvato! Lo trovi subito qui sotto e pronto per i capitoli.</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {assistantFeedback && (
          <div className="mt-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2B4C7E] sm:text-sm">
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              <span>Nota dell’assistente:</span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-[#292524]">
              {assistantFeedback}
            </p>
          </div>
        )}
      </section>

      {/* Elenco appunti salvati */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#292524] sm:text-xl">
              I tuoi appunti salvati ({ideas.length})
            </h2>
            {ideas.length > 0 && (
              <p className="mt-0.5 text-xs text-[#57534E] sm:text-sm">
                Spunta più ricordi insieme se vuoi unirli in un unico capitolo.
              </p>
            )}
          </div>

          {selectedIdeaIds.length > 0 && (
            <button
              type="button"
              onClick={() => void handleBuildSelected()}
              disabled={isLoading}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#245039] disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Scrivi capitolo dai {selectedIdeaIds.length} scelti</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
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
                className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                    : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#292524] hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filteredIdeas.length === 0 ? (
          <p className="mt-3.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4 text-sm text-[#57534E]">
            {ideas.length === 0
              ? 'Non hai ancora salvato nessun appunto qui. Racconta il primo qui sopra: resterà sempre ordinato e al sicuro.'
              : 'Nessun appunto in questa categoria al momento.'}
          </p>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            {filteredIdeas.map((idea) => {
              const catLabel = IDEA_CATEGORY_LABELS[idea.category];
              const factLabel = FACT_TYPE_LABELS[idea.factType];
              const isSelected = selectedIdeaIds.includes(idea.id);
              const isEditing = editingId === idea.id;
              const isConfirmingDelete = confirmDeleteId === idea.id;

              return (
                <article
                  key={idea.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-[#2F6649] bg-[#EDF5F0]/60'
                      : 'border-[#E2DACB] bg-[#F6F2EA]/70'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-[#2B4C7E]">
                        Modifica appunto
                      </p>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Titolo dell'appunto"
                        className="min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-white px-3 py-1.5 text-sm font-semibold text-[#292524]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {FACT_TYPE_CHOICES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setEditFactType(c.id)}
                            className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                              editFactType === c.id
                                ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                                : 'border-[#D8CFC0] bg-white text-[#292524]'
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
                        className="w-full rounded-xl border border-[#D8CFC0] bg-white p-3 text-sm leading-relaxed text-[#292524] sm:text-[15px]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(idea.id)}
                          disabled={!editContent.trim()}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-3.5 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          <span>Salva</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#292524]"
                        >
                          Annulla
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label={`Seleziona "${idea.title}" per creare un capitolo`}
                            onClick={() => toggleSelectIdea(idea.id)}
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              isSelected
                                ? 'border-[#2F6649] bg-[#2F6649] text-white'
                                : 'border-[#C6BFB3] bg-white text-transparent hover:border-[#2F6649]'
                            }`}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                              <span className="rounded-md bg-[#EDF2F8] px-2 py-0.5 text-[#2B4C7E]">
                                {factLabel}
                              </span>
                              {catLabel !== factLabel && (
                                <span className="rounded-md border border-[#E2DACB] bg-white px-2 py-0.5 text-[#57534E]">
                                  {catLabel}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1 font-serif text-base font-semibold text-[#292524] sm:text-lg">
                              {idea.title}
                            </h3>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onTurnIntoChapter(idea)}
                            disabled={isLoading}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#2B4C7E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1E3A63] disabled:opacity-50"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Scrivi capitolo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditing(idea)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D8CFC0] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:bg-[#EFEAE0]"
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
                                className="min-h-[38px] rounded-lg bg-[#8C3B24] px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524]"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(idea.id)}
                              aria-label={`Elimina ${idea.title}`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#E2DACB] bg-white px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#8C3B24]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Elimina</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#292524] sm:text-[15px]">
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
