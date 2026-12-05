'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, LogOut, Type } from 'lucide-react';
import {
  INTERVIEW_PHASES,
  getInterviewProgressSummary,
  type InterviewPhaseId,
} from '@/lib/editorial';

interface PhaseProgressBarProps {
  currentPhase: InterviewPhaseId;
  completedPhases: InterviewPhaseId[];
  onSelectPhase: (phaseId: InterviewPhaseId) => void;
  largeTextMode?: boolean;
  onToggleLargeText?: () => void;
  onSignOut?: () => void;
}

export default function PhaseProgressBar({
  currentPhase,
  completedPhases,
  onSelectPhase,
  largeTextMode = false,
  onToggleLargeText,
  onSignOut,
}: PhaseProgressBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const progress = getInterviewProgressSummary({
    currentPhase,
    completedPhases,
  });

  const currentShortTitle =
    INTERVIEW_PHASES.find((p) => p.id === currentPhase)?.shortTitle ??
    progress.currentPhaseTitle;

  return (
    <section
      aria-label="Avanzamento delle 7 tappe dell'intervista"
      className="shrink-0 border-b border-[#E6DFD8] bg-[#F5F0E8]/85"
    >
      <div className="mx-auto max-w-[1200px] px-4 py-2 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] font-medium text-[#6C6A64] sm:text-sm">
            <span className="font-mono text-xs font-medium text-[#CC785C] tabular-nums whitespace-nowrap">
              Passo {progress.currentPhase}/{progress.totalPhases}
            </span>
            <span aria-hidden="true" className="mx-2 text-[#8E8B82]">
              ·
            </span>
            <span className="font-medium text-[#141413] sm:hidden">
              {currentShortTitle}
            </span>
            <span className="hidden font-medium text-[#141413] sm:inline">
              {progress.currentPhaseTitle}
            </span>
          </p>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden font-mono text-xs text-[#6C6A64] tabular-nums md:inline">
              {progress.completedCount}/{progress.totalPhases} completati
            </span>

            {onToggleLargeText && (
              <button
                type="button"
                onClick={onToggleLargeText}
                aria-pressed={largeTextMode}
                aria-label={
                  largeTextMode
                    ? 'Testo grande attivo: tocca per tornare al testo normale'
                    : 'Attiva testo grande per leggere più facilmente'
                }
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  largeTextMode
                    ? 'bg-[#EFE9DE] text-[#141413]'
                    : 'text-[#6C6A64] hover:bg-[#EFE9DE]/70 hover:text-[#141413]'
                }`}
              >
                <Type className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{largeTextMode ? 'Testo +' : 'Testo'}</span>
              </button>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Esci dall’account"
                title="Esci dall’account"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#6C6A64] whitespace-nowrap shrink-0 transition-colors hover:bg-[#EFE9DE]/70 hover:text-[#C64545]"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Esci</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => !prev)}
              aria-expanded={mobileExpanded}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#E6DFD8] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#141413] sm:hidden"
            >
              <span>Tappe</span>
              {mobileExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#6C6A64]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#6C6A64]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Avanzamento dell'intervista editoriale"
          aria-valuenow={progress.currentPhase}
          aria-valuemin={1}
          aria-valuemax={progress.totalPhases}
          aria-valuetext={`Passo ${progress.currentPhase} di ${progress.totalPhases}: ${progress.currentPhaseTitle}`}
          className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#E6DFD8]"
        >
          <div
            className="h-full rounded-full bg-[#CC785C] transition-[width] duration-300 ease-out"
            style={{ width: `${progress.stepPercent}%` }}
          />
        </div>

        <div
          className={`${
            mobileExpanded ? 'grid' : 'hidden sm:grid'
          } mt-2 grid-cols-2 gap-1.5 sm:grid-cols-7`}
        >
          {INTERVIEW_PHASES.map((phase) => {
            const isCurrent = phase.id === currentPhase;
            const isDone = completedPhases.includes(phase.id);
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() => {
                  onSelectPhase(phase.id);
                  setMobileExpanded(false);
                }}
                aria-current={isCurrent ? 'step' : undefined}
                title={`Fase ${phase.id}: ${phase.title}`}
                className={`flex min-h-[36px] items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] ${
                  isCurrent
                    ? 'bg-[#181715] text-[#FAF9F5]'
                    : isDone
                      ? 'border border-[#5DB872]/35 bg-[#FAF9F5] text-[#2E6B46] hover:border-[#CC785C]'
                      : 'border border-[#E6DFD8] bg-[#FAF9F5] text-[#6C6A64] hover:border-[#CC785C]/50 hover:text-[#141413]'
                }`}
              >
                {isDone && !isCurrent && (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="tabular-nums">{phase.id}.</span>
                <span className="truncate sm:hidden lg:inline">{phase.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
