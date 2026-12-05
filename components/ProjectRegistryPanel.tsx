'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  RotateCcw,
  ChevronRight,
  CheckCircle2,
  Info,
  AlertCircle,
  Loader2,
  BookCheck,
} from 'lucide-react';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  IDEA_CATEGORY_LABELS,
  buildProjectExportText,
  getPhaseDefinition,
  getBookFileSlug,
  type ProjectState,
  type ToneCheckResult,
} from '@/lib/editorial';

interface ProjectRegistryPanelProps {
  projectState: ProjectState;
  onUpdateTitle: (newTitle: string) => void;
  onOpenExportModal: () => void;
  onGoToIdeas: () => void;
  onGoToDrafts: () => void;
  onRequestReset: () => void;
  toneCheckResult: ToneCheckResult | null;
  isCheckingTone: boolean;
  toneCheckError: string | null;
  onCheckTone: () => void;
}

export default function ProjectRegistryPanel({
  projectState,
  onUpdateTitle,
  onOpenExportModal,
  onGoToIdeas,
  onGoToDrafts,
  onRequestReset,
  toneCheckResult,
  isCheckingTone,
  toneCheckError,
  onCheckTone,
}: ProjectRegistryPanelProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectState.registry.bookWorkingTitle);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const totalTextsCount =
    projectState.chapters.length + projectState.ideas.length + projectState.drafts.length;

  const phase = getPhaseDefinition(projectState.currentPhase);
  const reg = projectState.registry;

  const approvedCount = projectState.chapters.filter((c) => c.status === 'approvata').length;
  const proposalCount = projectState.chapters.filter((c) => c.status === 'proposta').length;
  const draftCount = projectState.chapters.filter(
    (c) => c.status === 'da_completare' || c.status === 'revisione'
  ).length;

  const handleSaveTitle = () => {
    const clean = titleDraft.trim();
    if (clean) {
      onUpdateTitle(clean);
    }
    setEditingTitle(false);
  };

  const handleCopySummary = async () => {
    try {
      const text = buildProjectExportText(projectState, 'txt');
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      onOpenExportModal();
    }
  };

  const handleQuickDownload = (ext: 'txt' | 'md') => {
    const content = buildProjectExportText(projectState, ext);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `registro-${getBookFileSlug(projectState.registry.bookWorkingTitle)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label="Registro del progetto"
      className="flex flex-col rounded-2xl border border-[#E2DACB] bg-[#EFEAE0]/70 p-4"
    >
      <div className="border-b border-[#E2DACB] pb-3.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
          Registro del progetto
        </p>

        {editingTitle ? (
          <div className="mt-2 flex flex-col gap-2">
            <label htmlFor="working-title-input" className="sr-only">
              Titolo provvisorio del libro
            </label>
            <input
              id="working-title-input"
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#2B4C7E] bg-white px-3 py-1.5 text-sm font-semibold text-[#292524]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveTitle}
                className="min-h-[38px] rounded-lg bg-[#2B4C7E] px-3 py-1 text-xs font-semibold text-white"
              >
                Salva titolo
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(reg.bookWorkingTitle);
                  setEditingTitle(false);
                }}
                className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-3 py-1 text-xs font-semibold text-[#292524]"
              >
                Annulla
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1 flex items-start justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#292524]">
              {reg.bookWorkingTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTitleDraft(reg.bookWorkingTitle);
                setEditingTitle(true);
              }}
              aria-label="Modifica titolo provvisorio"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#57534E] hover:bg-white hover:text-[#292524]"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <p className="mt-1.5 text-xs font-medium text-[#57534E]">
          Passo {phase.id} di 7 · <strong className="text-[#292524]">{phase.title}</strong>
        </p>
        <p className="mt-0.5 text-xs text-[#57534E] tabular-nums">
          Passi completati: {projectState.completedPhases.length} su 7
        </p>
      </div>

      <div className="mt-3.5 space-y-4 text-sm">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
            Prossima azione consigliata
          </h3>
          <p className="mt-1 rounded-xl border border-[#E2DACB] bg-[#FCFBF7] p-3 text-xs leading-relaxed text-[#292524] sm:text-sm">
            {reg.nextAction}
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#292524]">
              Ricordi ({projectState.ideas.length})
            </h3>
            <button
              type="button"
              onClick={onGoToIdeas}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#2B4C7E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Vedi tutti</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {projectState.ideas.length === 0 ? (
            <p className="mt-1 text-xs text-[#57534E]">
              Nessun appunto salvato ancora.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {projectState.ideas.slice(-3).reverse().map((idea) => (
                <li
                  key={idea.id}
                  className="rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-3 py-2"
                >
                  <p className="text-[11px] font-semibold text-[#2B4C7E]">
                    {IDEA_CATEGORY_LABELS[idea.category]}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#292524] line-clamp-1">
                    {idea.title}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#292524]">
              Capitoli ({projectState.chapters.length})
            </h3>
            <button
              type="button"
              onClick={onGoToDrafts}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#2B4C7E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Apri libro</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-[#57534E] tabular-nums">
            {draftCount} da completare · {proposalCount} pronti · {approvedCount} approvati
          </p>
          {projectState.chapters.length > 0 && (
            <ul className="mt-1.5 space-y-1.5">
              {projectState.chapters
                .slice()
                .sort((a, b) => a.order - b.order)
                .slice(0, 3)
                .map((chapter) => (
                  <li
                    key={chapter.id}
                    className="rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-3 py-2"
                  >
                    <p className="text-[11px] font-medium text-[#57534E]">
                      Cap. {chapter.order} · {BOOK_CHAPTER_STATUS_LABELS[chapter.status]}
                    </p>
                    <p className="text-sm font-medium text-[#292524] line-clamp-1">
                      {chapter.title}
                    </p>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[#E2DACB] pt-3.5">
          <h3 className="text-sm font-semibold text-[#292524]">Scheda editoriale</h3>
          <dl className="mt-1.5 space-y-2 text-xs leading-relaxed">
            <div>
              <dt className="font-semibold text-[#57534E]">Idea centrale</dt>
              <dd className="text-[#292524]">
                {reg.bookConcept || 'Da scoprire nel Passo 1'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#57534E]">Lettori</dt>
              <dd className="text-[#292524]">
                {reg.targetReaders || 'Da definire nel Passo 3'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#57534E]">Voce e stile</dt>
              <dd className="text-[#292524]">
                {reg.styleGuidelines || 'Da definire nel Passo 4'}
              </dd>
            </div>
            {reg.itemsToVerify.length > 0 && (
              <div>
                <dt className="font-semibold text-[#8C3B24]">
                  Cose da verificare ({reg.itemsToVerify.length})
                </dt>
                <dd className="text-[#292524]">
                  {reg.itemsToVerify.slice(-2).join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="border-t border-[#E2DACB] pt-3.5">
          <h3 className="text-sm font-semibold text-[#292524]">
            Coerenza dello stile
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
            Controlla se i tuoi capitoli mantengono lo stesso tono naturale.
          </p>

          <button
            type="button"
            onClick={onCheckTone}
            disabled={isCheckingTone || totalTextsCount === 0}
            className="mt-2 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#2B4C7E]/35 bg-[#FCFBF7] px-3 py-1.5 text-xs font-semibold text-[#2B4C7E] whitespace-nowrap transition-colors hover:bg-[#EDF2F8] disabled:cursor-not-allowed disabled:border-[#E2DACB] disabled:text-[#A8A29E] disabled:hover:bg-[#FCFBF7]"
          >
            {isCheckingTone ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Controllo del tono...</span>
              </>
            ) : (
              <>
                <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Analizza tono dei testi</span>
              </>
            )}
          </button>

          {toneCheckError && (
            <div
              role="alert"
              className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-2.5 text-xs font-medium text-[#8C3B24]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{toneCheckError}</span>
            </div>
          )}

          {toneCheckResult && !isCheckingTone && (
            <div className="mt-2.5 rounded-xl border border-[#E2DACB] bg-[#FCFBF7] p-3 text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-[#292524]">
                {toneCheckResult.coherence === 'coerente' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2F6649]" aria-hidden="true" />
                ) : toneCheckResult.coherence === 'da_allineare' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#8C3B24]" aria-hidden="true" />
                ) : (
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
                )}
                <span>{toneCheckResult.verdictLabel}</span>
              </div>

              <p className="mt-1 text-[#57534E]">
                {toneCheckResult.shortAnalysis}
              </p>

              {toneCheckResult.gentleSuggestions.length > 0 && (
                <div className="mt-2 border-t border-[#E2DACB] pt-1.5">
                  <p className="font-semibold text-[#292524]">
                    Proposte facoltative:
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#57534E]">
                    {toneCheckResult.gentleSuggestions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 space-y-2 border-t border-[#E2DACB] pt-3.5">
        <button
          type="button"
          onClick={handleCopySummary}
          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-xs font-semibold text-[#292524] whitespace-nowrap hover:bg-white"
        >
          {copiedSummary ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#2F6649]" aria-hidden="true" />
              <span>Riepilogo copiato!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copia riepilogo</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleQuickDownload('txt')}
            className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#2B4C7E] px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#1E3A63]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scarica .txt</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDownload('md')}
            className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#2B4C7E]/35 bg-[#FCFBF7] px-2.5 py-1.5 text-xs font-semibold text-[#2B4C7E] whitespace-nowrap hover:bg-[#EDF2F8]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scarica .md</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          className="mt-1 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-white/70 hover:text-[#8C3B24]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ricomincia un nuovo progetto</span>
        </button>
      </div>
    </aside>
  );
}
