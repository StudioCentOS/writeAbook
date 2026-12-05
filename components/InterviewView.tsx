'use client';

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import {
  INTERVIEW_PHASES,
  getPhaseDefinition,
  type ChatMessage,
  type InterviewPhaseId,
} from '@/lib/editorial';
import VoiceTextarea from './VoiceTextarea';

interface InterviewViewProps {
  currentPhase: InterviewPhaseId;
  completedPhases: InterviewPhaseId[];
  messages: ChatMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  onSelectPhase: (phaseId: InterviewPhaseId) => void;
  onSendMessage: (text: string) => void;
  onRequestPhaseSummary: () => void;
  onConfirmAdvancePhase: () => void;
  onRequestDraftProposal: (sourceText: string) => void;
}

export default function InterviewView({
  currentPhase,
  completedPhases,
  messages,
  isLoading,
  errorMessage,
  onSelectPhase,
  onSendMessage,
  onRequestPhaseSummary,
  onConfirmAdvancePhase,
  onRequestDraftProposal,
}: InterviewViewProps) {
  const [inputText, setInputText] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);

  const phaseDef = getPhaseDefinition(currentPhase);
  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');

  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');

  const toggleOption = (option: string, multiSelect: boolean) => {
    if (multiSelect) {
      setSelectedOptions((prev) =>
        prev.includes(option) ? prev.filter((o) => o !== option) : [...prev, option]
      );
    } else {
      setSelectedOptions([option]);
    }
  };

  const handleSubmit = () => {
    const parts: string[] = [];
    if (selectedOptions.length > 0) {
      parts.push(`Scelte indicate: ${selectedOptions.join(', ')}.`);
    }
    if (inputText.trim()) {
      parts.push(inputText.trim());
    }
    const combined = parts.join(' ').trim();
    if (!combined || isLoading) return;

    onSendMessage(combined);
    setInputText('');
    setSelectedOptions([]);
  };

  const handleSendSelectedOnly = () => {
    if (selectedOptions.length === 0 || isLoading) return;
    const text =
      inputText.trim().length > 0
        ? `Scelte indicate: ${selectedOptions.join(', ')}. ${inputText.trim()}`
        : `Scelte indicate: ${selectedOptions.join(', ')}.`;
    onSendMessage(text);
    setInputText('');
    setSelectedOptions([]);
  };

  return (
    <div className="space-y-4">
      {/* Striscia delle 7 fasi */}
      <div className="rounded-xl border border-[#D6CEBE] bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Percorso dell&apos;intervista · Fase {phaseDef.id} di 7
            </p>
            <h1 className="mt-0.5 font-serif text-2xl font-semibold text-[#1C1917]">
              {phaseDef.id}. {phaseDef.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={onRequestPhaseSummary}
            disabled={isLoading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-1.5 text-sm font-medium text-[#1C1917] whitespace-nowrap shrink-0 hover:bg-[#F3EFE6] disabled:opacity-50"
          >
            <ClipboardList className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>Riepiloga questa fase</span>
          </button>
        </div>

        <p className="mt-1.5 text-sm leading-relaxed text-[#44403C]">
          {phaseDef.description}
        </p>

        <nav
          aria-label="Fasi dell'intervista"
          className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#E5DEC9] pt-3 sm:grid-cols-4 lg:flex lg:items-center lg:justify-between"
        >
          {INTERVIEW_PHASES.map((phase) => {
            const isActive = phase.id === currentPhase;
            const isDone = completedPhases.includes(phase.id);
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() => onSelectPhase(phase.id)}
                aria-current={isActive ? 'step' : undefined}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : isDone
                      ? 'border-[#D6CEBE] bg-[#F3EFE6] text-[#1C1917] hover:border-[#1E3A8A]'
                      : 'border-[#E5DEC9] bg-[#FAF8F4] text-[#57534E] hover:border-[#D6CEBE] hover:text-[#1C1917]'
                }`}
              >
                {isDone && !isActive && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#166534]" aria-hidden="true" />
                )}
                <span className="tabular-nums">{phase.id}.</span>
                <span>{phase.shortTitle}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Conversazione */}
      <div className="space-y-4" aria-live="polite">
        {messages.map((msg) => {
          const isAssistant = msg.role === 'assistant';
          return (
            <article
              key={msg.id}
              className={`rounded-xl border p-5 sm:p-6 ${
                isAssistant
                  ? 'border-[#D6CEBE] bg-white'
                  : 'border-[#E5DEC9] bg-[#F3EFE6]'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-3 text-xs text-[#57534E]">
                <span className="font-semibold text-[#1C1917]">
                  {isAssistant ? 'Assistente Editoriale' : 'Autore'}
                </span>
                {msg.phaseId && (
                  <span>
                    Fase {msg.phaseId} di 7
                  </span>
                )}
              </div>

              <div className="max-w-2xl text-base leading-relaxed text-[#1C1917] space-y-3">
                <Markdown>{msg.content}</Markdown>
              </div>

              {isAssistant && msg.id === lastAssistantMsg?.id && msg.isPhaseSummary && (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E5DEC9] pt-4">
                  <button
                    type="button"
                    onClick={onConfirmAdvancePhase}
                    disabled={isLoading}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#166534] px-5 py-2.5 text-base font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#14532D] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {currentPhase < 7
                        ? 'Sì, hai capito bene — vai alla fase successiva'
                        : 'Sì, conferma chiusura delle 7 fasi'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="text-sm text-[#57534E]">
                    Oppure scrivi qui sotto cosa vuoi correggere o aggiungere.
                  </span>
                </div>
              )}
            </article>
          );
        })}

        {isLoading && (
          <div
            role="status"
            className="rounded-xl border border-[#D6CEBE] bg-white p-5 text-base text-[#57534E]"
          >
            Sto leggendo con attenzione ciò che hai condiviso per prepararti la prossima domanda...
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-[#9A3412]/30 bg-[#FEF2F2] p-4 text-sm text-[#9A3412]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Non sono riuscito a contattare l&apos;assistente</p>
              <p className="mt-1">{errorMessage}</p>
            </div>
          </div>
        )}
      </div>

      {/* Opzioni cliccabili dell'ultima domanda */}
      {lastAssistantMsg?.quickOptions &&
        lastAssistantMsg.quickOptions.options.length > 0 &&
        !isLoading && (
          <div className="rounded-xl border border-[#E5DEC9] bg-[#F3EFE6] p-4 sm:p-5">
            <p className="text-sm font-medium text-[#1C1917]">
              {lastAssistantMsg.quickOptions.prompt ||
                'Puoi rispondere al volo scegliendo una o più opzioni qui sotto:'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {lastAssistantMsg.quickOptions.options.map((opt) => {
                const isSelected = selectedOptions.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      toggleOption(
                        opt,
                        lastAssistantMsg.quickOptions?.multiSelect ?? true
                      )
                    }
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-[#D6CEBE] bg-white text-[#1C1917] hover:border-[#1E3A8A]'
                    }`}
                  >
                    {isSelected && <Check className="h-4 w-4" aria-hidden="true" />}
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {selectedOptions.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSendSelectedOnly}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#172E6E]"
                >
                  <span>Invia scelte selezionate ({selectedOptions.length})</span>
                </button>
                <span className="text-xs text-[#57534E]">
                  Puoi anche aggiungere altre parole nella casella qui sotto prima di inviare.
                </span>
              </div>
            )}
          </div>
        )}

      {/* Casella di scrittura e dettatura vocale */}
      <VoiceTextarea
        id="interview-composer"
        label="La tua risposta"
        helperText="Puoi scrivere come parli o usare il microfono"
        placeholder="Racconta pure a modo tuo, anche a frasi brevi o disordinate..."
        value={inputText}
        onChange={setInputText}
        onSubmit={handleSubmit}
        submitLabel="Invia risposta"
        isSubmitting={isLoading}
        rows={4}
        secondaryAction={
          lastUserMsg
            ? {
                label: 'Trasforma in proposta di testo',
                onClick: () =>
                  onRequestDraftProposal(
                    inputText.trim() || lastUserMsg.content
                  ),
                disabled: !inputText.trim() && !lastUserMsg,
              }
            : undefined
        }
      />
    </div>
  );
}
