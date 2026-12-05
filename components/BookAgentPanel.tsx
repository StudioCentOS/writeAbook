'use client';

import React, { useState } from 'react';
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
    label: 'Organizza e scrivi tutto il libro dai miei ricordi',
    instruction:
      'Leggi tutto lo stato del mio libro, controlla i ricordi già raccolti, proponi eventuali nuovi ricordi ordinati e prepara o migliora i capitoli completi senza toccare quelli già approvati. Verifica anche lo stile e dimmi il prossimo passo.',
    icon: Wand2,
  },
  {
    id: 'audit-kdp',
    label: 'Controlla stile, errori e cosa manca per Amazon KDP',
    instruction:
      'Controlla la qualità letteraria dei testi (stile, naturalezza, zero frasi fatte) e verifica esattamente cosa manca per preparare copertina e scheda Amazon KDP.',
    icon: ShieldCheck,
  },
  {
    id: 'cover-title',
    label: 'Proponi titolo, copertina e presentazione del libro',
    instruction:
      'Leggi tutto ciò che ho raccontato e preparami 3 proposte complete di titolo, sottotitolo, frase di copertina, stile grafico e scheda Amazon KDP fedeli alle mie parole.',
    icon: Palette,
  },
  {
    id: 'sync-all',
    label: 'Controlla e prepara invio su NotebookLM e Google Drive',
    instruction:
      'Controlla i miei taccuini Google NotebookLM via MCP e la cartella Google Drive, poi prepara l’aggiornamento completo del libro su entrambi dopo la mia conferma.',
    icon: Cloud,
  },
] as const;

export default function BookAgentPanel({
  projectState,
  largeTextMode = true,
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
      const token = googleAccessTokenProvider();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/book-agent', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          instruction: clean,
          projectState,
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
    } catch {
      setAgentError(
        'Connessione assente mentre l’Agente del Libro stava lavorando. I tuoi testi restano al sicuro qui.'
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
      className="space-y-5 rounded-3xl border-2 border-[#1E3A8A]/45 bg-white p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A8A] text-white">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-bold text-[#111827] sm:text-2xl">
              Agente Completo del Libro
            </h2>
            <p
              className={`mt-1 leading-relaxed text-[#374151] ${
                largeTextMode ? 'text-[17px]' : 'text-[15px]'
              }`}
            >
              Chiedi una cosa sola a voce o tocca un pulsante: l’agente legge i tuoi ricordi, controlla stile e fatti, prepara i capitoli, la copertina KDP e collega NotebookLM e Drive. <strong>Decidi sempre tu prima di salvare.</strong>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2 text-[14px] font-bold text-[#111827]">
          Libro pronto al {readinessPercent}% · {readiness.totalWords} parole · Google{' '}
          {hasGoogleToken ? 'collegato' : 'da collegare'}
        </div>
      </div>

      {/* 4 Grandi Missioni pronte in 1 tocco */}
      <div>
        <p className="mb-2 text-[15px] font-bold text-[#374151]">
          Scegli un’azione automatica completa con un tocco:
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {ONE_TAP_MISSIONS.map((mission) => {
            const Icon = mission.icon;
            return (
              <button
                key={mission.id}
                type="button"
                disabled={isRunning}
                onClick={() => void runAgentMission(mission.instruction)}
                className={`flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-[#1E3A8A]/40 bg-[#FAF8F4] px-4 py-3 text-left font-bold text-[#111827] transition-colors hover:border-[#1E3A8A] hover:bg-[#EEF2FF] disabled:opacity-55 ${
                  largeTextMode ? 'text-[17px]' : 'text-[15px]'
                }`}
              >
                <Icon className="h-6 w-6 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                <span>{mission.label}</span>
              </button>
            );
          })}
        </div>

        {onOpenFileImport && (
          <button
            type="button"
            onClick={onOpenFileImport}
            className="mt-2.5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#14532D]/45 bg-[#F0FDF4] px-4 py-2.5 text-[16px] font-bold text-[#14532D] hover:bg-[#DCFCE7]"
          >
            <FolderOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Oppure carica prima nuove foto, PDF o file Word (OCR)</span>
          </button>
        )}
      </div>

      {/* Comando a voce o scritto personalizzato */}
      <div className="rounded-2xl border-2 border-[#D6CEBE] bg-[#FAF8F4] p-3.5">
        <p className="mb-2 text-[15px] font-bold text-[#111827]">
          Oppure dì a voce all’agente che cosa deve fare adesso:
        </p>
        <MobileVoiceComposer
          id="book-agent-voice-input"
          value={customInstruction}
          onChange={setCustomInstruction}
          onSubmit={() => void runAgentMission(customInstruction)}
          isSubmitting={isRunning}
          placeholder="Es. Sistema i capitoli dell’infanzia, controlla lo stile e preparami il pacchetto per NotebookLM..."
          submitLabel={isRunning ? 'Agente al lavoro...' : 'Avvia Agente'}
          largeTextMode={largeTextMode}
        />

        <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#D6CEBE] bg-white px-3.5 py-2">
          <input
            type="checkbox"
            checked={requireConfirmBeforeSync}
            onChange={(e) => setRequireConfirmBeforeSync(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[#14532D]"
          />
          <span className="text-[15px] font-bold text-[#111827]">
            Chiedimi sempre conferma prima di salvare nel libro o inviare a Google
          </span>
        </label>
      </div>

      {isRunning && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border-2 border-[#1E3A8A]/40 bg-[#EEF2FF] p-4 text-[17px] font-bold text-[#172554]"
        >
          <Loader2 className="h-6 w-6 animate-spin shrink-0" aria-hidden="true" />
          <span>
            L’agente sta eseguendo gli strumenti interni: lettura ricordi, stile, struttura capitoli e controlli KDP...
          </span>
        </div>
      )}

      {agentError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#7C2D12]/40 bg-[#FEF2F2] p-4 text-[16px] font-bold text-[#7C2D12]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{agentError}</span>
        </div>
      )}

      {applySuccessMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border-2 border-[#14532D]/40 bg-[#F0FDF4] p-4 text-[17px] font-bold text-[#14532D]"
        >
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{applySuccessMessage}</span>
        </div>
      )}

      {/* Risultato completo dell'Agente + Approvazione Human-First */}
      {agentResult && (
        <div className="space-y-4 rounded-2xl border-2 border-[#14532D]/45 bg-[#FAF8F4] p-4 sm:p-5">
          {/* Risposta parlata */}
          <div className="rounded-2xl border border-[#D6CEBE] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-lg font-bold text-[#111827]">
                Ecco cosa ha fatto l’Agente per te
              </h3>
              <button
                type="button"
                onClick={() => onSpeakText(agentResult.reply, 'book-agent-reply')}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-3.5 py-1.5 text-[15px] font-bold ${
                  speakingItemId === 'book-agent-reply'
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#1E3A8A]/45 bg-[#EEF2FF] text-[#172554]'
                }`}
              >
                <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  {speakingItemId === 'book-agent-reply' ? 'Ferma voce' : 'Ascolta'}
                </span>
              </button>
            </div>
            <p
              className={`mt-2 whitespace-pre-wrap leading-relaxed text-[#111827] ${
                largeTextMode ? 'text-[18px]' : 'text-[16px]'
              }`}
            >
              {agentResult.reply}
            </p>
          </div>

          {/* Passaggi eseguiti (Tools & MCP trace in italiano chiaro) */}
          {agentResult.executedSteps.length > 0 && (
            <div className="space-y-2">
              <p className="text-[15px] font-bold text-[#374151]">
                Strumenti usati dall’agente:
              </p>
              <ul className="space-y-2">
                {agentResult.executedSteps.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-start gap-2.5 rounded-xl border border-[#D6CEBE] bg-white p-3"
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        step.status === 'done'
                          ? 'text-[#14532D]'
                          : step.status === 'needs_google_auth'
                          ? 'text-[#7C2D12]'
                          : 'text-[#1E3A8A]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-[#111827]">
                        {step.labelItalian}
                      </p>
                      <p className="text-[14px] text-[#374151]">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Audit stile se eseguito */}
          {agentResult.proposals.toneAudit && (
            <div className="rounded-2xl border border-[#D6CEBE] bg-white p-4">
              <p className="text-[16px] font-bold text-[#111827]">
                Controllo qualità e stile: {agentResult.proposals.toneAudit.verdictLabel}
              </p>
              <p className="mt-1 text-[15px] text-[#374151]">
                {agentResult.proposals.toneAudit.shortAnalysis}
              </p>
              {agentResult.proposals.toneAudit.gentleSuggestions.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-[#374151]">
                  {agentResult.proposals.toneAudit.gentleSuggestions
                    .slice(0, 3)
                    .map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                </ul>
              )}
            </div>
          )}

          {/* Proposte di copertina selezionabili */}
          {agentResult.proposals.coverProposals.length > 0 && (
            <div className="space-y-2">
              <p className="text-[15px] font-bold text-[#111827]">
                Scegli l’idea di copertina da applicare:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {agentResult.proposals.coverProposals.map((cov, idx) => {
                  const active = selectedCoverIndex === idx;
                  return (
                    <button
                      key={cov.id || idx}
                      type="button"
                      onClick={() => setSelectedCoverIndex(idx)}
                      className={`rounded-2xl border-2 p-3 text-left transition-colors ${
                        active
                          ? 'border-[#14532D] bg-[#F0FDF4]'
                          : 'border-[#D6CEBE] bg-white hover:border-[#1E3A8A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-[16px] font-bold text-[#111827]">
                          {cov.title}
                        </span>
                        {active && (
                          <Check className="h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
                        )}
                      </div>
                      <p className="mt-1 text-[14px] text-[#374151]">{cov.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Riepilogo capitoli / ricordi pronti */}
          {(agentResult.proposals.chaptersToUpsert.length > 0 ||
            agentResult.proposals.sourcesToAdd.length > 0) && (
            <div className="rounded-2xl border border-[#D6CEBE] bg-white p-4 space-y-2">
              <div className="flex items-center gap-2 text-[16px] font-bold text-[#111827]">
                <BookOpen className="h-5 w-5 text-[#14532D]" aria-hidden="true" />
                <span>
                  Pronti per tua conferma: {agentResult.proposals.sourcesToAdd.length} ricordi e{' '}
                  {agentResult.proposals.chaptersToUpsert.length} capitoli
                </span>
              </div>
              {agentResult.proposals.chaptersToUpsert.map((ch, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#D6CEBE]/70 bg-[#FAF8F4] px-3 py-2 text-[14px]"
                >
                  <p className="font-bold text-[#111827]">
                    Capitolo {ch.order}: {ch.title}
                  </p>
                  <p className="text-[#374151]">{ch.summary}</p>
                </div>
              ))}
            </div>
          )}

          {/* KDP checklist se preparata */}
          {agentResult.proposals.kdpChecklist && (
            <div className="rounded-2xl border border-[#D6CEBE] bg-white p-4">
              <div className="flex items-center gap-2 text-[16px] font-bold text-[#111827]">
                <FileText className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
                <span>Scheda Amazon KDP ({agentResult.proposals.kdpChecklist.readyPercent}% pronta)</span>
              </div>
              <p className="mt-1 text-[14px] text-[#374151]">
                {agentResult.proposals.kdpChecklist.suggestedDescription}
              </p>
              {agentResult.proposals.kdpChecklist.missingSteps.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-[#7C2D12]">
                  {agentResult.proposals.kdpChecklist.missingSteps.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Pulsanti finali Human-First */}
          {(hasChangesToSave ||
            agentResult.proposals.requiresExternalSyncConfirmation?.notebookLm ||
            agentResult.proposals.requiresExternalSyncConfirmation?.googleDrive) && (
            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              {hasChangesToSave && (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => void handleConfirmApply(false)}
                  className="inline-flex min-h-[58px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#14532D] px-5 py-3 text-[17px] font-bold text-white hover:bg-[#0F3F22] disabled:opacity-55"
                >
                  {isApplying ? (
                    <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <BookCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                  <span>Conferma e salva nel Libro</span>
                </button>
              )}

              <button
                type="button"
                disabled={isApplying}
                onClick={() => void handleConfirmApply(true)}
                className="inline-flex min-h-[58px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1E3A8A] px-5 py-3 text-[17px] font-bold text-white hover:bg-[#172554] disabled:opacity-55"
              >
                <Cloud className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Conferma e invia a NotebookLM & Drive</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
