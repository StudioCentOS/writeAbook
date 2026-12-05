'use client';

import React from 'react';
import {
  BookOpen,
  Download,
  Feather,
  FolderKanban,
  ArrowRight,
  ShieldCheck,
  Mic,
  CheckCircle2,
} from 'lucide-react';
import {
  getDisplayAuthorName,
  getDisplayBookTitle,
  getPhaseDefinition,
  type ProjectState,
} from '@/lib/editorial';

interface HomeViewProps {
  projectState: ProjectState;
  onStartInterview: () => void;
  onOpenIdeaCapture: () => void;
  onOpenRegistry: () => void;
  onOpenExport: () => void;
  onOpenDrafts: () => void;
}

export default function HomeView({
  projectState,
  onStartInterview,
  onOpenIdeaCapture,
  onOpenRegistry,
  onOpenExport,
  onOpenDrafts,
}: HomeViewProps) {
  const phase = getPhaseDefinition(projectState.currentPhase);
  const displayAuthor = getDisplayAuthorName(projectState.registry.authorName);
  const displayTitle = getDisplayBookTitle(projectState.registry.bookWorkingTitle);
  const hasStarted =
    projectState.messages.length > 1 ||
    projectState.completedPhases.length > 0 ||
    projectState.ideas.length > 0;

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
      <div className="border-b border-[#E5DEC9] pb-8">
        <p className="text-sm font-medium text-[#57534E]">
          Il tuo spazio personale di scrittura · Autore: {displayAuthor}
        </p>
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-5xl text-balance">
          {displayTitle}
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#44403C]">
          Benvenuto{projectState.registry.authorName?.trim() ? ` ${projectState.registry.authorName.trim()}` : ''}. Qui costruiamo il tuo libro con calma, un piccolo passo alla volta.
          Puoi parlare liberamente o scrivere come ti viene: niente parole difficili e decidi sempre tu.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#57534E]">
          <span className="font-medium text-[#1C1917]">
            Fase {phase.id} di 7 · {phase.title}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {projectState.ideas.length}{' '}
            {projectState.ideas.length === 1 ? 'idea o ricordo' : 'idee e ricordi'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {projectState.drafts.length}{' '}
            {projectState.drafts.length === 1 ? 'testo salvato' : 'testi salvati'}
          </span>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <button
          type="button"
          onClick={onStartInterview}
          className="group flex min-h-[156px] flex-col justify-between rounded-xl border border-[#1E3A8A] bg-[#1E3A8A] p-6 text-left text-white transition-colors hover:bg-[#172E6E]"
        >
          <div className="flex items-start justify-between gap-4">
            <BookOpen className="h-7 w-7 shrink-0 text-white/90" aria-hidden="true" />
            <ArrowRight
              className="h-5 w-5 shrink-0 text-white/80 transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <span className="block font-serif text-2xl font-semibold">
              {hasStarted ? 'Continua intervista' : 'Inizia / Continua intervista'}
            </span>
            <span className="mt-1.5 block text-base text-white/85">
              Rispondi a una domanda alla volta per dare forma al libro (Fase {phase.id} di 7).
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenIdeaCapture}
          className="group flex min-h-[156px] flex-col justify-between rounded-xl border border-[#D6CEBE] bg-white p-6 text-left text-[#1C1917] transition-colors hover:border-[#1E3A8A] hover:bg-[#F3EFE6]/60"
        >
          <div className="flex items-start justify-between gap-4">
            <Feather className="h-7 w-7 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
            <ArrowRight
              className="h-5 w-5 shrink-0 text-[#57534E] transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <span className="block font-serif text-2xl font-semibold">
              Racconta un&apos;idea o un ricordo
            </span>
            <span className="mt-1.5 block text-base text-[#57534E]">
              Annota o detta subito un episodio, un pensiero o un dettaglio prima che scappi.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenRegistry}
          className="group flex min-h-[156px] flex-col justify-between rounded-xl border border-[#D6CEBE] bg-white p-6 text-left text-[#1C1917] transition-colors hover:border-[#1E3A8A] hover:bg-[#F3EFE6]/60"
        >
          <div className="flex items-start justify-between gap-4">
            <FolderKanban className="h-7 w-7 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
            <ArrowRight
              className="h-5 w-5 shrink-0 text-[#57534E] transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <span className="block font-serif text-2xl font-semibold">
              Registro del progetto
            </span>
            <span className="mt-1.5 block text-base text-[#57534E]">
              Vedi a colpo d&apos;occhio la fase attuale, i ricordi raccolti, le bozze e i prossimi passi.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="group flex min-h-[156px] flex-col justify-between rounded-xl border border-[#D6CEBE] bg-white p-6 text-left text-[#1C1917] transition-colors hover:border-[#1E3A8A] hover:bg-[#F3EFE6]/60"
        >
          <div className="flex items-start justify-between gap-4">
            <Download className="h-7 w-7 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
            <ArrowRight
              className="h-5 w-5 shrink-0 text-[#57534E] transition-transform group-hover:translate-x-1"
              aria-hidden="true"
            />
          </div>
          <div className="mt-5">
            <span className="block font-serif text-2xl font-semibold">
              Esporta / Copia tutto
            </span>
            <span className="mt-1.5 block text-base text-[#57534E]">
              Copia tutto il lavoro negli appunti o salva su Google Drive per Amazon KDP.
            </span>
          </div>
        </button>
      </div>

      {projectState.drafts.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5DEC9] bg-[#F3EFE6] px-6 py-4">
          <div>
            <p className="text-base font-semibold text-[#1C1917]">
              Hai {projectState.drafts.length}{' '}
              {projectState.drafts.length === 1 ? 'testo salvato' : 'testi salvati'} in Bozze e Proposte
            </p>
            <p className="text-sm text-[#57534E]">
              Bozze, proposte e versioni approvate sono sempre tenute separate.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDrafts}
            className="min-h-[44px] rounded-lg border border-[#D6CEBE] bg-white px-4 py-2 text-base font-medium text-[#1C1917] whitespace-nowrap shrink-0 hover:bg-[#FAF8F4]"
          >
            Apri bozze e testi
          </button>
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#E5DEC9] pt-8 sm:grid-cols-3">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#166534]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Decidi sempre tu</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
              Ogni idea o testo dell&apos;assistente è solo una proposta. Nulla cambia senza il tuo sì.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Mic className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Puoi parlare a voce</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
              Premi il pulsante del microfono e racconta come parli ogni giorno, senza preoccuparti della forma.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">Nessun fatto inventato</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
              Ricordi, citazioni e date non vengono mai inventati: ciò che manca viene segnalato da verificare.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
