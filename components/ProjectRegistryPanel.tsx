'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Info,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  BOOK_CHAPTER_STATUS_LABELS,
  IDEA_CATEGORY_LABELS,
  buildProjectExportText,
  getBookFileSlug,
  getPhaseDefinition,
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
      className="flex flex-col rounded-xl border border-[#E6DFD8] bg-[#F5F0E8] p-5"
    >
      <div className="border-b border-[#E6DFD8] pb-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6C6A64]">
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
              className="min-h-[40px] w-full rounded-lg border border-[#CC785C] bg-[#FAF9F5] px-3 py-1.5 text-sm font-medium text-[#141413]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveTitle}
                className="min-h-[36px] rounded-lg bg-[#CC785C] px-3 py-1 text-xs font-medium text-white hover:bg-[#A9583E]"
              >
                Salva titolo
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(reg.bookWorkingTitle);
                  setEditingTitle(false);
                }}
                className="min-h-[36px] rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#141413]"
              >
                Annulla
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1.5 flex items-start justify-between gap-2">
            <h2 className="font-serif text-[22px] font-normal leading-tight tracking-[-0.02em] text-[#141413]">
              {reg.bookWorkingTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTitleDraft(reg.bookWorkingTitle);
                setEditingTitle(true);
              }}
              aria-label="Modifica titolo provvisorio"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#6C6A64] hover:bg-[#EFE9DE] hover:text-[#141413]"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <p className="mt-2 text-xs text-[#6C6A64] tabular-nums">
          Passo {phase.id}/7 · <span className="font-medium text-[#141413]">{phase.title}</span>
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-[#6C6A64] tabular-nums">
          Passi completati: {projectState.completedPhases.length} su 7
        </p>
      </div>

      <div className="mt-4 space-y-5 text-sm">
        <div>
          <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#6C6A64]">
            Prossima azione consigliata
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#252523] sm:text-[13px]">
            {reg.nextAction}
          </p>
        </div>

        <div className="border-t border-[#E6DFD8] pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[#141413]">
              Ricordi ({projectState.ideas.length})
            </h3>
            <button
              type="button"
              onClick={onGoToIdeas}
              className="inline-flex min-h-[30px] items-center gap-1 text-xs font-medium text-[#CC785C] hover:text-[#A9583E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Vedi tutti</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {projectState.ideas.length === 0 ? (
            <p className="mt-1.5 text-xs text-[#6C6A64]">
              Nessun appunto salvato ancora.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E6DFD8]">
              {projectState.ideas.slice(-3).reverse().map((idea) => (
                <li key={idea.id} className="py-2 first:pt-0 last:pb-0">
                  <p className="text-[11px] font-medium text-[#CC785C]">
                    {IDEA_CATEGORY_LABELS[idea.category]}
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-[#141413] line-clamp-1">
                    {idea.title}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[#E6DFD8] pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-[#141413]">
              Capitoli ({projectState.chapters.length})
            </h3>
            <button
              type="button"
              onClick={onGoToDrafts}
              className="inline-flex min-h-[30px] items-center gap-1 text-xs font-medium text-[#CC785C] hover:text-[#A9583E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Apri libro</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-[#6C6A64] tabular-nums">
            {draftCount} da completare · {proposalCount} pronti · {approvedCount} approvati
          </p>
          {projectState.chapters.length > 0 && (
            <ul className="mt-2 divide-y divide-[#E6DFD8]">
              {projectState.chapters
                .slice()
                .sort((a, b) => a.order - b.order)
                .slice(0, 4)
                .map((chapter) => (
                  <li key={chapter.id} className="py-2 first:pt-0 last:pb-0">
                    <p className="font-mono text-[11px] text-[#6C6A64]">
                      Cap. {chapter.order} · {BOOK_CHAPTER_STATUS_LABELS[chapter.status]}
                    </p>
                    <p className="text-[13px] font-medium text-[#141413] line-clamp-1">
                      {chapter.title}
                    </p>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[#E6DFD8] pt-4">
          <h3 className="text-sm font-medium text-[#141413]">Scheda editoriale</h3>
          <dl className="mt-2 space-y-2 text-xs leading-relaxed">
            <div>
              <dt className="font-medium text-[#6C6A64]">Idea centrale</dt>
              <dd className="text-[#252523]">
                {reg.bookConcept || 'Da scoprire nel Passo 1'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#6C6A64]">Lettori</dt>
              <dd className="text-[#252523]">
                {reg.targetReaders || 'Da definire nel Passo 3'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#6C6A64]">Voce e stile</dt>
              <dd className="text-[#252523]">
                {reg.styleGuidelines || 'Da definire nel Passo 4'}
              </dd>
            </div>
            {reg.itemsToVerify.length > 0 && (
              <div>
                <dt className="font-medium text-[#C64545]">
                  Cose da verificare ({reg.itemsToVerify.length})
                </dt>
                <dd className="text-[#252523]">
                  {reg.itemsToVerify.slice(-2).join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="border-t border-[#E6DFD8] pt-4">
          <h3 className="text-sm font-medium text-[#141413]">
            Coerenza dello stile
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6C6A64]">
            Controlla se i tuoi capitoli mantengono lo stesso tono naturale.
          </p>

          <button
            type="button"
            onClick={onCheckTone}
            disabled={isCheckingTone || totalTextsCount === 0}
            className="mt-2.5 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141413] whitespace-nowrap transition-colors hover:bg-[#EFE9DE] disabled:cursor-not-allowed disabled:text-[#8E8B82] disabled:hover:bg-[#FAF9F5]"
          >
            {isCheckingTone ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#CC785C]" aria-hidden="true" />
                <span>Controllo del tono...</span>
              </>
            ) : (
              <>
                <BookCheck className="h-3.5 w-3.5 text-[#CC785C]" aria-hidden="true" />
                <span>Analizza tono dei testi</span>
              </>
            )}
          </button>

          {toneCheckError && (
            <div
              role="alert"
              className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#C64545]/30 bg-[#FDF2F2] p-2.5 text-xs font-medium text-[#A63535]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{toneCheckError}</span>
            </div>
          )}

          {toneCheckResult && !isCheckingTone && (
            <div className="mt-2.5 rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] p-3 text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 font-medium text-[#141413]">
                {toneCheckResult.coherence === 'coerente' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2E6B46]" aria-hidden="true" />
                ) : toneCheckResult.coherence === 'da_allineare' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#C64545]" aria-hidden="true" />
                ) : (
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#CC785C]" aria-hidden="true" />
                )}
                <span>{toneCheckResult.verdictLabel}</span>
              </div>

              <p className="mt-1 text-[#3D3D3A]">
                {toneCheckResult.shortAnalysis}
              </p>

              {toneCheckResult.gentleSuggestions.length > 0 && (
                <div className="mt-2 border-t border-[#E6DFD8] pt-1.5">
                  <p className="font-medium text-[#141413]">
                    Proposte facoltative:
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#6C6A64]">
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

      <div className="mt-5 space-y-2 border-t border-[#E6DFD8] pt-4">
        <button
          type="button"
          onClick={handleCopySummary}
          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141413] whitespace-nowrap hover:bg-white"
        >
          {copiedSummary ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#2E6B46]" aria-hidden="true" />
              <span>Riepilogo copiato!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#6C6A64]" aria-hidden="true" />
              <span>Copia riepilogo</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleQuickDownload('txt')}
            className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#181715] px-2.5 py-1.5 text-xs font-medium text-[#FAF9F5] whitespace-nowrap hover:bg-[#252320]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scarica .txt</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDownload('md')}
            className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-medium text-[#141413] whitespace-nowrap hover:bg-[#EFE9DE]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scarica .md</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          className="mt-1 flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#6C6A64] hover:bg-[#EFE9DE] hover:text-[#C64545]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ricomincia un nuovo progetto</span>
        </button>
      </div>
    </aside>
  );
}
