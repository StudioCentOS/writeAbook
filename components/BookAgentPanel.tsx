'use client';

import React, { useState } from 'react';
import { auth } from '@/lib/firebase';
import {
  AlertCircle,
  BookCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  FileText,
  FolderOpen,
  Loader2,
  Palette,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  getBookReadinessSummary,
  type CoverProposal,
  type ProjectState,
} from '@/lib/editorial';
import {
  computeBookProgressPercent,
  type BookAgentResponse,
} from '@/lib/bookAgent';
import { playSuccessChime } from '@/lib/voiceAudio';
import MobileVoiceComposer from './MobileVoiceComposer';

interface BookAgentPanelProps {
  projectState: ProjectState;
  largeTextMode?: boolean;
  speakingItemId: string | null;
  autoReadReplies: boolean;
  hasGoogleToken: boolean;
  linkedNotebookName?: string;
  googleAccessTokenProvider: () => string | null;
  onSpeakText: (text: string, itemId: string) => void;
  onOpenFileImport?: () => void;
  onApplyAgentProposals: (
    response: BookAgentResponse,
    options: {
      applySources: boolean;
      applyChapters: boolean;
      applyRegistry: boolean;
      selectedCoverProposal: CoverProposal | null;
      syncNotebookLm: boolean;
      syncGoogleDrive: boolean;
    }
  ) => Promise<void>;
}

const ONE_TAP_MISSIONS = [
  {
    id: 'full-book',
    label: 'Organizza gli appunti e scrivi i capitoli del libro',
    instruction:
      'Leggi tutto lo stato del mio libro, controlla gli appunti già raccolti, proponi eventuali nuovi appunti ordinati per scopo e prepara o migliora i capitoli completi senza toccare quelli già approvati. Verifica anche lo stile e dimmi il prossimo passo.',
    icon: Wand2,
  },
  {
    id: 'audit-kdp',
    label: 'Controlla scorrevolezza e cosa manca per stampare',
    instruction:
      'Controlla la qualità letteraria dei testi (stile, naturalezza, zero frasi fatte) e verifica esattamente cosa manca per preparare copertina e stampa del libro.',
    icon: ShieldCheck,
  },
  {
    id: 'cover-title',
    label: 'Proponi titolo, copertina e presentazione sul retro',
    instruction:
      'Leggi tutto ciò che ho raccontato e preparami 3 proposte complete di titolo, sottotitolo, frase di copertina, stile grafico e presentazione fedeli alle mie parole.',
    icon: Palette,
  },
  {
    id: 'sync-all',
    label: 'Prepara salvataggio su Google Drive e taccuino esterno',
    instruction:
      'Controlla i miei taccuini Google NotebookLM e la cartella Google Drive, poi prepara l’aggiornamento completo del libro su entrambi dopo la mia conferma.',
    icon: Cloud,
  },
] as const;

export default function BookAgentPanel({
  projectState,
  largeTextMode = false,
  speakingItemId,
  autoReadReplies,
  hasGoogleToken,
  linkedNotebookName,
  googleAccessTokenProvider,
  onSpeakText,
  onOpenFileImport,
  onApplyAgentProposals,
}: BookAgentPanelProps) {
  const [customInstruction, setCustomInstruction] = useState('');
  const [requireConfirmBeforeSync, setRequireConfirmBeforeSync] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentResult, setAgentResult] = useState<BookAgentResponse | null>(null);
  const [applySuccessMessage, setApplySuccessMessage] = useState<string | null>(null);
  const [selectedCoverIndex, setSelectedCoverIndex] = useState(0);

  const readiness = getBookReadinessSummary(projectState);
  const readinessPercent = computeBookProgressPercent(readiness);

  const runAgentMission = async (instructionText: string) => {
    const clean = instructionText.trim();
    if (!clean || isRunning) return;
    setIsRunning(true);
    setAgentError(null);
    setApplySuccessMessage(null);

    try {
      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        throw new Error('Accedi al tuo account per usare l’agente del libro.');
      }
      const firebaseIdToken = await firebaseUser.getIdToken();
      const token = googleAccessTokenProvider();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Firebase-ID-Token': firebaseIdToken,
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/book-agent', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          instruction: clean,
          bookId: projectState.id,
          allowExternalSync: !requireConfirmBeforeSync,
          linkedNotebookName,
        }),
      });
      const data = (await res.json()) as BookAgentResponse & { error?: string };
      if (!res.ok || data.error || !data.reply) {
        setAgentError(
          data.error ||
            'L’Agente del Libro non è riuscito a completare l’operazione. Riprova tra un momento.'
        );
        return;
      }

      setAgentResult(data);
      setSelectedCoverIndex(0);
      setCustomInstruction('');
      playSuccessChime();

      if (autoReadReplies) {
        onSpeakText(data.reply, 'book-agent-reply');
      }
    } catch (error) {
      setAgentError(
        error instanceof Error
          ? error.message
          : 'Connessione assente mentre l’Agente del Libro stava lavorando. I tuoi testi restano al sicuro qui.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleConfirmApply = async (alsoSyncExternal: boolean) => {
    if (!agentResult || isApplying) return;
    setIsApplying(true);
    setAgentError(null);

    try {
      const chosenCover =
        agentResult.proposals.coverProposals[selectedCoverIndex] ?? null;
      await onApplyAgentProposals(agentResult, {
        applySources: agentResult.proposals.sourcesToAdd.length > 0,
        applyChapters: agentResult.proposals.chaptersToUpsert.length > 0,
        applyRegistry: Boolean(
          agentResult.proposals.registryPatch || chosenCover
        ),
        selectedCoverProposal: chosenCover,
        syncNotebookLm: alsoSyncExternal,
        syncGoogleDrive: alsoSyncExternal,
      });

      playSuccessChime();
      const addedCh = agentResult.proposals.chaptersToUpsert.length;
      const addedSrc = agentResult.proposals.sourcesToAdd.length;
      setApplySuccessMessage(
        alsoSyncExternal
          ? `Fatto! Salvate le proposte nel tuo libro (${addedSrc} ricordi, ${addedCh} capitoli) e avviato il salvataggio su NotebookLM e Google Drive.`
          : `Fatto! Applicato tutto nel tuo libro (${addedSrc} ricordi, ${addedCh} capitoli${
              chosenCover ? ', copertina scelta' : ''
            }).`
      );
      setAgentResult(null);
    } catch (err) {
      setAgentError(
        err instanceof Error
          ? err.message
          : 'Errore durante l’applicazione delle proposte al libro.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  const hasChangesToSave = Boolean(
    agentResult &&
      (agentResult.proposals.sourcesToAdd.length > 0 ||
        agentResult.proposals.chaptersToUpsert.length > 0 ||
        agentResult.proposals.coverProposals.length > 0 ||
        agentResult.proposals.registryPatch)
  );

  return (
    <section
      aria-label="Agente Regista Interno del Libro"
      className="space-y-4 rounded-2xl border border-[#E6DFD8] bg-[#FAF9F5] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CC785C] text-[#FFFFFF]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413]">
              Assistente Completo del Libro
            </h2>
            <p
              className={`mt-1 leading-relaxed text-[#6C6A64] ${
                largeTextMode ? 'text-[15px] sm:text-base' : 'text-sm'
              }`}
            >
              Chiedi a voce o tocca un pulsante: legge i tuoi appunti, li mette in ordine per scopo e prepara capitoli, titolo e copertina. <strong className="text-[#141413]">Decidi sempre tu prima di salvare.</strong>
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DFD8] bg-[#F5F0E8] px-3 py-1.5 font-mono text-xs text-[#6C6A64] tabular-nums">
          Pronto al <strong className="text-[#141413]">{readinessPercent}%</strong> · {readiness.totalWords} parole
        </div>
      </div>

      <div>
        <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#6C6A64]">
          Cosa vuoi fare adesso?
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ONE_TAP_MISSIONS.map((mission) => {
            const Icon = mission.icon;
            return (
              <button
                key={mission.id}
                type="button"
                disabled={isRunning}
                onClick={() => void runAgentMission(mission.instruction)}
                className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] px-3.5 py-2.5 text-left font-medium text-[#141413] transition-colors hover:border-[#CC785C] hover:bg-[#F5F0E8] disabled:opacity-55 ${
                  largeTextMode ? 'text-[15px]' : 'text-sm'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-[#CC785C]" aria-hidden="true" />
                <span>{mission.label}</span>
              </button>
            );
          })}
        </div>

        {onOpenFileImport && (
          <button
            type="button"
            onClick={onOpenFileImport}
            className="mt-2.5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6DFD8] bg-[#EFE9DE] px-3.5 py-2 text-sm font-medium text-[#141413] hover:border-[#CC785C]"
          >
            <FolderOpen className="h-4 w-4 shrink-0 text-[#A9583E]" aria-hidden="true" />
            <span>Carica foto di una pagina o documento</span>
          </button>
        )}
      </div>

      <div className="rounded-xl border border-[#E6DFD8] bg-[#F5F0E8] p-4">
        <p className="mb-2 text-xs font-medium text-[#141413] sm:text-sm">
          Oppure chiedi a voce cosa vuoi sistemare:
        </p>
        <MobileVoiceComposer
          id="book-agent-voice-input"
          value={customInstruction}
          onChange={setCustomInstruction}
          onSubmit={() => void runAgentMission(customInstruction)}
          isSubmitting={isRunning}
          placeholder="Es. Sistema i capitoli dell’infanzia e suggerisci un bel titolo..."
          submitLabel={isRunning ? 'Al lavoro...' : 'Chiedi all’Assistente'}
          largeTextMode={largeTextMode}
        />

        <label className="mt-3 flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] px-3 py-1.5">
          <input
            type="checkbox"
            checked={requireConfirmBeforeSync}
            onChange={(e) => setRequireConfirmBeforeSync(e.target.checked)}
            className="h-4 w-4 shrink-0 accent-[#CC785C]"
          />
          <span className="text-xs font-medium text-[#141413] sm:text-sm">
            Chiedimi sempre conferma prima di salvare o inviare a Google
          </span>
        </label>
      </div>

      {isRunning && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#E6DFD8] bg-[#EFE9DE] p-3.5 text-sm font-medium text-[#141413]"
        >
          <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#CC785C]" aria-hidden="true" />
          <span>
            Sto leggendo i tuoi appunti e preparando tutto con calma...
          </span>
        </div>
      )}

      {agentError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#C64545]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#A63535]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{agentError}</span>
        </div>
      )}

      {applySuccessMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#2E6B46]/30 bg-[#F2F8F4] p-3.5 text-sm font-medium text-[#2E6B46]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{applySuccessMessage}</span>
        </div>
      )}

      {agentResult && (
        <div className="space-y-3.5 rounded-xl border border-[#E6DFD8] bg-[#F5F0E8] p-4 sm:p-5">
          <div className="rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-xl font-normal text-[#141413]">
                Ecco la mia proposta per te
              </h3>
              <button
                type="button"
                onClick={() => onSpeakText(agentResult.reply, 'book-agent-reply')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium sm:text-sm ${
                  speakingItemId === 'book-agent-reply'
                    ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                    : 'border-[#E6DFD8] bg-[#FAF9F5] text-[#141413] hover:bg-[#EFE9DE]'
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[#CC785C]" aria-hidden="true" />
                <span>
                  {speakingItemId === 'book-agent-reply' ? 'Ferma voce' : 'Ascolta'}
                </span>
              </button>
            </div>
            <p
              className={`mt-2.5 whitespace-pre-wrap leading-relaxed text-[#252523] ${
                largeTextMode ? 'text-base sm:text-[17px]' : 'text-sm sm:text-[15px]'
              }`}
            >
              {agentResult.reply}
            </p>
          </div>

          {agentResult.executedSteps.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6C6A64]">
                Passaggi completati
              </p>
              <ul className="space-y-1.5">
                {agentResult.executedSteps.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-start gap-2 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-3"
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        step.status === 'done'
                          ? 'text-[#2E6B46]'
                          : step.status === 'needs_google_auth'
                          ? 'text-[#A63535]'
                          : 'text-[#A9583E]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141413]">
                        {step.labelItalian}
                      </p>
                      <p className="text-xs text-[#6C6A64]">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {agentResult.proposals.toneAudit && (
            <div className="rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-3.5">
              <p className="text-sm font-semibold text-[#141413]">
                Controllo stile: {agentResult.proposals.toneAudit.verdictLabel}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#6C6A64] sm:text-sm">
                {agentResult.proposals.toneAudit.shortAnalysis}
              </p>
              {agentResult.proposals.toneAudit.gentleSuggestions.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[#6C6A64]">
                  {agentResult.proposals.toneAudit.gentleSuggestions
                    .slice(0, 3)
                    .map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                </ul>
              )}
            </div>
          )}

          {agentResult.proposals.coverProposals.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#141413] sm:text-sm">
                Scegli l’idea di copertina:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {agentResult.proposals.coverProposals.map((cov, idx) => {
                  const active = selectedCoverIndex === idx;
                  return (
                    <button
                      key={cov.id || idx}
                      type="button"
                      onClick={() => setSelectedCoverIndex(idx)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#CC785C] bg-[#FFFDF9]'
                          : 'border-[#E6DFD8] bg-[#FFFFFF] hover:border-[#CC785C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-base font-medium text-[#141413]">
                          {cov.title}
                        </span>
                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-[#CC785C]" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#6C6A64]">{cov.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(agentResult.proposals.chaptersToUpsert.length > 0 ||
            agentResult.proposals.sourcesToAdd.length > 0) && (
            <div className="space-y-2 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-3.5">
              <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                <BookOpen className="h-4 w-4 text-[#CC785C]" aria-hidden="true" />
                <span>
                  Pronti per tua conferma: {agentResult.proposals.sourcesToAdd.length} ricordi e{' '}
                  {agentResult.proposals.chaptersToUpsert.length} capitoli
                </span>
              </div>
              {agentResult.proposals.chaptersToUpsert.map((ch, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#EBE6DF] bg-[#FAF9F5] px-3 py-2 text-xs sm:text-sm"
                >
                  <p className="font-medium text-[#141413]">
                    Capitolo {ch.order}: {ch.title}
                  </p>
                  <p className="text-[#6C6A64]">{ch.summary}</p>
                </div>
              ))}
            </div>
          )}

          {agentResult.proposals.kdpChecklist && (
            <div className="rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-3.5">
              <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                <FileText className="h-4 w-4 text-[#A9583E]" aria-hidden="true" />
                <span>Scheda Amazon KDP ({agentResult.proposals.kdpChecklist.readyPercent}% pronta)</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#6C6A64] sm:text-sm">
                {agentResult.proposals.kdpChecklist.suggestedDescription}
              </p>
              {agentResult.proposals.kdpChecklist.missingSteps.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[#A63535]">
                  {agentResult.proposals.kdpChecklist.missingSteps.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {agentResult.webSources && agentResult.webSources.length > 0 && (
            <div className="rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-3.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#A9583E]">
                Fonti web verificate (Ricerca Google)
              </p>
              <ul className="mt-1.5 space-y-1 text-xs sm:text-sm">
                {agentResult.webSources.map((src, idx) => (
                  <li key={idx}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#A9583E] underline underline-offset-2 hover:text-[#141413]"
                    >
                      {src.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(hasChangesToSave ||
            agentResult.proposals.requiresExternalSyncConfirmation?.notebookLm ||
            agentResult.proposals.requiresExternalSyncConfirmation?.googleDrive) && (
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              {hasChangesToSave && (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => void handleConfirmApply(false)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#CC785C] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#B8674C] disabled:opacity-55"
                >
                  {isApplying ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <BookCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>Conferma e salva nel Libro</span>
                </button>
              )}

              <button
                type="button"
                disabled={isApplying}
                onClick={() => void handleConfirmApply(true)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#181715] px-4 py-2 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-55"
              >
                <Cloud className="h-4 w-4 shrink-0 text-[#CC785C]" aria-hidden="true" />
                <span>Conferma e invia a NotebookLM &amp; Drive</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
