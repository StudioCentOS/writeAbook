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

  const currentShortTitle =
    INTERVIEW_PHASES.find((p) => p.id === currentPhase)?.shortTitle ??
    progress.currentPhaseTitle;

  return (
    <section
      aria-label="Avanzamento delle 7 tappe dell'intervista"
      className="shrink-0 border-b border-[#E2DACB] bg-[#EFEAE0]/70"
    >
      <div className="mx-auto max-w-6xl px-3.5 py-2 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-[13px] font-medium text-[#57534E] sm:text-sm">
            <span className="font-semibold text-[#2B4C7E] tabular-nums whitespace-nowrap">
              Passo {progress.currentPhase}/{progress.totalPhases}
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#A8A29E]">
              ·
            </span>
            <span className="font-semibold text-[#292524] sm:hidden">
              {currentShortTitle}
            </span>
            <span className="hidden font-semibold text-[#292524] sm:inline">
              {progress.currentPhaseTitle}
            </span>
          </p>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden text-xs font-medium text-[#57534E] tabular-nums sm:inline">
              {progress.completedCount} di {progress.totalPhases} completati
            </span>
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => !prev)}
              aria-expanded={mobileExpanded}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D8CFC0] bg-[#FCFBF7] px-2.5 py-1 text-xs font-semibold text-[#292524] sm:hidden"
            >
              <span>Tappe</span>
              {mobileExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#57534E]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#57534E]" aria-hidden="true" />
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
          className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#DFD6C5]"
        >
          <div
            className="h-full rounded-full bg-[#2B4C7E] transition-[width] duration-300 ease-out"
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
                className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[34px] ${
                  isCurrent
                    ? 'bg-[#2B4C7E] text-white'
                    : isDone
                      ? 'border border-[#2F6649]/35 bg-[#FCFBF7] text-[#2F6649] hover:border-[#2B4C7E]'
                      : 'border border-[#E2DACB] bg-[#FCFBF7] text-[#57534E] hover:border-[#2B4C7E] hover:text-[#292524]'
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
