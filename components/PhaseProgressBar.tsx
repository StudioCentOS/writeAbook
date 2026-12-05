'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  INTERVIEW_PHASES,
  getInterviewProgressSummary,
  type InterviewPhaseId,
} from '@/lib/editorial';

interface PhaseProgressBarProps {
  currentPhase: InterviewPhaseId;
  completedPhases: InterviewPhaseId[];
  onSelectPhase: (phaseId: InterviewPhaseId) => void;
}

export default function PhaseProgressBar({
  currentPhase,
  completedPhases,
  onSelectPhase,
}: PhaseProgressBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const progress = getInterviewProgressSummary({
    currentPhase,
    completedPhases,
  });

  return (
    <section
      aria-label="Avanzamento delle 7 tappe dell'intervista"
      className="shrink-0 border-b border-[#D6CEBE] bg-[#F3EFE6]"
    >
      <div className="mx-auto max-w-7xl px-3.5 py-2 sm:px-8 sm:py-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[15px] font-bold leading-snug text-[#111827] sm:text-base">
            <span className="text-[#172554] tabular-nums whitespace-nowrap">
              Passo {progress.currentPhase}/{progress.totalPhases}
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#374151]">
              ·
            </span>
            <span className="sm:hidden">
              {INTERVIEW_PHASES.find((p) => p.id === currentPhase)?.shortTitle ?? progress.currentPhaseTitle}
            </span>
            <span className="hidden sm:inline">{progress.currentPhaseTitle}</span>
          </p>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-sm font-semibold text-[#374151] tabular-nums">
              {progress.completedCount} di {progress.totalPhases} completati
            </span>
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => !prev)}
              aria-expanded={mobileExpanded}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#9CA3AF] bg-white px-3 py-1.5 text-[15px] font-bold text-[#111827] sm:hidden"
            >
              <span>Tappe ({progress.totalPhases})</span>
              {mobileExpanded ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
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
          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#D6CEBE]"
        >
          <div
            className="h-full rounded-full bg-[#1E3A8A] transition-[width] duration-300 ease-out"
            style={{ width: `${progress.stepPercent}%` }}
          />
        </div>

        <div
          className={`${
            mobileExpanded ? 'grid' : 'hidden sm:grid'
          } mt-2.5 grid-cols-2 gap-2 sm:grid-cols-7 sm:gap-2`}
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
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[15px] font-bold whitespace-nowrap transition-colors sm:min-h-[40px] sm:text-sm ${
                  isCurrent
                    ? 'bg-[#1E3A8A] text-white'
                    : isDone
                      ? 'border border-[#14532D]/40 bg-white text-[#14532D] hover:border-[#1E3A8A]'
                      : 'border border-[#D6CEBE] bg-white text-[#111827] hover:border-[#1E3A8A]'
                }`}
              >
                {isDone && !isCurrent && (
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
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
