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
      className="flex flex-col rounded-2xl border-2 border-[#D6CEBE] bg-[#F3EFE6] p-5"
    >
      <div className="border-b border-[#D6CEBE] pb-4">
        <p className="text-[14px] font-bold uppercase tracking-wider text-[#374151]">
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
              className="min-h-[46px] w-full rounded-xl border-2 border-[#1E3A8A] bg-white px-3.5 py-2 text-[16px] font-bold text-[#111827]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveTitle}
                className="min-h-[44px] rounded-xl bg-[#1E3A8A] px-4 py-2 text-[15px] font-bold text-white"
              >
                Salva titolo
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(reg.bookWorkingTitle);
                  setEditingTitle(false);
                }}
                className="min-h-[44px] rounded-xl border border-[#9CA3AF] bg-white px-4 py-2 text-[15px] font-bold text-[#111827]"
              >
                Annulla
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1.5 flex items-start justify-between gap-2">
            <h2 className="font-serif text-xl font-bold text-[#111827]">
              {reg.bookWorkingTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTitleDraft(reg.bookWorkingTitle);
                setEditingTitle(true);
              }}
              aria-label="Modifica titolo provvisorio"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#374151] hover:bg-white hover:text-[#111827]"
            >
              <Edit3 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        <p className="mt-2 text-[15px] font-medium text-[#374151]">
          Passo {phase.id} di 7 · <strong className="text-[#111827]">{phase.title}</strong>
        </p>
        <p className="mt-0.5 text-[14px] font-semibold text-[#374151] tabular-nums">
          Passi completati: {projectState.completedPhases.length} su 7
        </p>
      </div>

      <div className="mt-4 space-y-5 text-[15px]">
        <div>
          <h3 className="font-bold text-[#111827]">Prossima azione consigliata</h3>
          <p className="mt-1.5 rounded-xl border border-[#E5DEC9] bg-white p-3.5 leading-relaxed text-[#374151]">
            {reg.nextAction}
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-[#111827]">
              Ricordi e fatti ({projectState.ideas.length})
            </h3>
            <button
              type="button"
              onClick={onGoToIdeas}
              className="inline-flex min-h-[40px] items-center gap-1 text-[15px] font-bold text-[#172554] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Vedi tutti</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {projectState.ideas.length === 0 ? (
            <p className="mt-1.5 text-[15px] text-[#374151]">
              Nessun appunto salvato ancora. Puoi raccontare un ricordo in qualsiasi momento.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {projectState.ideas.slice(-3).reverse().map((idea) => (
                <li
                  key={idea.id}
                  className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2.5"
                >
                  <p className="text-[14px] font-bold text-[#172554]">
                    {IDEA_CATEGORY_LABELS[idea.category]}
                  </p>
                  <p className="mt-0.5 font-bold text-[#111827] line-clamp-1">
                    {idea.title}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-[#111827]">
              Capitoli del libro ({projectState.chapters.length})
            </h3>
            <button
              type="button"
              onClick={onGoToDrafts}
              className="inline-flex min-h-[40px] items-center gap-1 text-[15px] font-bold text-[#172554] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Apri libro</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-[14px] font-semibold text-[#374151] tabular-nums">
            {draftCount} da completare · {proposalCount} pronti · {approvedCount} approvati
          </p>
          {projectState.chapters.length > 0 && (
            <ul className="mt-2 space-y-2">
              {projectState.chapters
                .slice()
                .sort((a, b) => a.order - b.order)
                .slice(0, 3)
                .map((chapter) => (
                  <li
                    key={chapter.id}
                    className="rounded-xl border border-[#E5DEC9] bg-white px-3.5 py-2.5"
                  >
                    <p className="text-[14px] font-semibold text-[#374151]">
                      Cap. {chapter.order} · {BOOK_CHAPTER_STATUS_LABELS[chapter.status]}
                    </p>
                    <p className="font-bold text-[#111827] line-clamp-1">
                      {chapter.title}
                    </p>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[#D6CEBE] pt-4">
          <h3 className="font-bold text-[#111827]">Scheda editoriale finora</h3>
          <dl className="mt-2 space-y-2.5 text-[14px] leading-relaxed">
            <div>
              <dt className="font-bold text-[#374151]">Idea centrale</dt>
              <dd className="text-[#111827]">
                {reg.bookConcept || 'Da scoprire insieme nel Passo 1'}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-[#374151]">Lettori</dt>
              <dd className="text-[#111827]">
                {reg.targetReaders || 'Da definire nel Passo 3'}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-[#374151]">Voce e stile</dt>
              <dd className="text-[#111827]">
                {reg.styleGuidelines || 'Da definire nel Passo 4'}
              </dd>
            </div>
            {reg.itemsToVerify.length > 0 && (
              <div>
                <dt className="font-bold text-[#7C2D12]">
                  Cose da verificare ({reg.itemsToVerify.length})
                </dt>
                <dd className="text-[#111827]">
                  {reg.itemsToVerify.slice(-2).join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Analisi breve coerenza di tono (Passo 4) */}
        <div className="border-t border-[#D6CEBE] pt-4">
          <h3 className="font-bold text-[#111827]">
            Coerenza dello stile
          </h3>
          <p className="mt-1 text-[14px] leading-relaxed text-[#374151]">
            Controlla se i tuoi capitoli e ricordi mantengono lo stesso tono naturale.
          </p>

          <button
            type="button"
            onClick={onCheckTone}
            disabled={isCheckingTone || totalTextsCount === 0}
            className="mt-2.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#1E3A8A] bg-white px-4 py-2 text-[15px] font-bold text-[#172554] whitespace-nowrap transition-colors hover:bg-[#EEF2FF] disabled:cursor-not-allowed disabled:border-[#D6CEBE] disabled:text-[#6B7280] disabled:hover:bg-white"
          >
            {isCheckingTone ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Controllo del tono...</span>
              </>
            ) : (
              <>
                <BookCheck className="h-4 w-4" aria-hidden="true" />
                <span>Analizza tono dei testi</span>
              </>
            )}
          </button>

          {toneCheckError && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#7C2D12]/35 bg-[#FEF2F2] p-3 text-[14px] font-semibold text-[#7C2D12]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{toneCheckError}</span>
            </div>
          )}

          {toneCheckResult && !isCheckingTone && (
            <div className="mt-3 rounded-xl border border-[#E5DEC9] bg-white p-3.5 text-[14px] leading-relaxed">
              <div className="flex items-center gap-1.5 font-bold text-[#111827]">
                {toneCheckResult.coherence === 'coerente' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14532D]" aria-hidden="true" />
                ) : toneCheckResult.coherence === 'da_allineare' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#7C2D12]" aria-hidden="true" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                )}
                <span>{toneCheckResult.verdictLabel}</span>
              </div>

              <p className="mt-1.5 text-[#374151]">
                {toneCheckResult.shortAnalysis}
              </p>

              {toneCheckResult.gentleSuggestions.length > 0 && (
                <div className="mt-2 border-t border-[#E5DEC9] pt-2">
                  <p className="font-bold text-[#111827]">
                    Proposte facoltative (decidi tu):
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#374151]">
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

      <div className="mt-6 space-y-2.5 border-t border-[#D6CEBE] pt-4">
        <button
          type="button"
          onClick={handleCopySummary}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#D6CEBE] bg-white px-4 py-2 text-[15px] font-bold text-[#111827] whitespace-nowrap hover:bg-[#FAF8F4]"
        >
          {copiedSummary ? (
            <>
              <Check className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>Riepilogo copiato!</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copia riepilogo</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleQuickDownload('txt')}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3 py-2 text-[15px] font-bold text-white whitespace-nowrap hover:bg-[#172554]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Scarica .txt</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDownload('md')}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#1E3A8A] bg-white px-3 py-2 text-[15px] font-bold text-[#172554] whitespace-nowrap hover:bg-[#EEF2FF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Scarica .md</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          className="mt-1 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[14px] font-bold text-[#374151] hover:bg-white/80 hover:text-[#7C2D12]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Ricomincia un nuovo progetto</span>
        </button>
      </div>
    </aside>
  );
}
