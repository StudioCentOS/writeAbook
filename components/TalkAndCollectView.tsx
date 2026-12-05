'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Eraser,
  FileUp,
  Heart,
  HelpCircle,
  Loader2,
  PlusCircle,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  PROJECT_FORMAT_LABELS,
  getDisplayBookTitle,
  type BookChapter,
  type ChatMessage,
  type InterviewPhaseId,
  type ProjectFormat,
} from '@/lib/editorial';
import MobileVoiceComposer from './MobileVoiceComposer';

interface TalkAndCollectViewProps {
  authorName?: string;
  bookTitle?: string;
  projectFormat?: ProjectFormat;
  dailyWritingFrequency?: string;
  onboardingCompleted?: boolean;
  currentPhase: InterviewPhaseId;
  completedPhases: InterviewPhaseId[];
  messages: ChatMessage[];
  chapters: BookChapter[];
  ideasCount: number;
  isLoading: boolean;
  isBuildingFullBook: boolean;
  errorMessage: string | null;
  autoReadReplies: boolean;
  speakingMessageId: string | null;
  onToggleAutoRead: () => void;
  onSpeakText: (text: string, itemId: string) => void;
  onSendMessage: (text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => void;
  onClearMessages: () => void;
  onRequestPhaseSummary: () => Promise<void>;
  onConfirmAdvancePhase: () => void;
  onBuildFullBook: () => Promise<void>;
  onOpenChapter: (chapterId?: string) => void;
  onOpenNewChapterBuilder: () => void;
  onOpenOnboarding?: () => void;
  onOpenFileImport?: () => void;
  onOpenBookAgent?: () => void;
  largeTextMode?: boolean;
}

const EASY_STARTERS = [
  {
    label: 'Racconto la mia vita',
    prompt: 'Vorrei raccontare la mia storia di vita, passo dopo passo.',
    icon: BookOpen,
  },
  {
    label: 'Un ricordo speciale',
    prompt: 'Voglio raccontarti un ricordo speciale che vorrei mettere nel libro.',
    icon: Heart,
  },
  {
    label: 'Fammi una domanda tu',
    prompt: 'Fammi tu una domanda semplice per aiutarmi a cominciare.',
    icon: HelpCircle,
  },
];

export default function TalkAndCollectView({
  authorName,
  bookTitle,
  projectFormat = 'libro_singolo',
  dailyWritingFrequency,
  onboardingCompleted = false,
  currentPhase,
  completedPhases,
  messages,
  chapters,
  ideasCount,
  isLoading,
  isBuildingFullBook,
  errorMessage,
  autoReadReplies,
  speakingMessageId,
  onToggleAutoRead,
  onSpeakText,
  onSendMessage,
  onDeleteMessage,
  onClearMessages,
  onRequestPhaseSummary,
  onConfirmAdvancePhase,
  onBuildFullBook,
  onOpenChapter,
  onOpenNewChapterBuilder,
  onOpenOnboarding,
  onOpenFileImport,
  onOpenBookAgent,
  largeTextMode = true,
}: TalkAndCollectViewProps) {
  const [inputValue, setInputValue] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [showPhaseGenres, setShowPhaseGenres] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const lastMessage = messages[messages.length - 1];
  const userTurnsCount = messages.filter((m) => m.role === 'user').length;
  const activeQuickOptions =
    lastMessage?.role === 'assistant' ? lastMessage.quickOptions : undefined;
  const showPhaseConfirmBar =
    lastMessage?.role === 'assistant' && Boolean(lastMessage.isPhaseSummary);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const handleToggleOption = (option: string, multiSelect: boolean) => {
    if (!multiSelect) {
      setSelectedOptions([option]);
      return;
    }
    setSelectedOptions((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const handleSendSelectedOptions = async () => {
    if (selectedOptions.length === 0 || isLoading) return;
    const text = selectedOptions.join(', ');
    setSelectedOptions([]);
    setShowPhaseGenres(false);
    await onSendMessage(text);
  };

  const handleSubmitText = async () => {
    const clean = inputValue.trim();
    if (!clean || isLoading) return;
    setInputValue('');
    setSelectedOptions([]);
    await onSendMessage(clean);
  };

  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const canSuggestFullBook = userTurnsCount >= 2 || ideasCount >= 1;
  const isFreshWelcome = messages.length === 1 && messages[0].id === 'msg-welcome';

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-2 md:h-auto md:gap-4">
      {/* Conversazione aperta stile Gemini: caratteri grandi AAA, zero muri di testo */}
      <div
        aria-label="Conversazione guidata per il libro"
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-1 py-1.5 md:max-h-[58vh]"
      >
        {messages.map((msg, idx) => {
          const isAssistant = msg.role === 'assistant';
          const isSpeaking = speakingMessageId === msg.id;
          const isWelcome = idx === 0 && msg.id === 'msg-welcome';
          const isConfirmingDelete = confirmDeleteMsgId === msg.id;

          if (!isAssistant) {
            return (
              <div key={msg.id} className="flex flex-col items-end gap-1.5">
                <div className="max-w-[90%] rounded-3xl bg-[#1E3A8A] px-4 py-3 text-white shadow-xs">
                  <p
                    className={`whitespace-pre-wrap leading-[1.6] ${
                      largeTextMode ? 'text-[20px]' : 'text-[18px]'
                    }`}
                  >
                    {msg.content}
                  </p>
                </div>

                {isConfirmingDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMessage(msg.id);
                        setConfirmDeleteMsgId(null);
                      }}
                      className="min-h-[40px] rounded-xl bg-[#7C2D12] px-3 py-1 text-sm font-bold text-white"
                    >
                      Conferma elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMsgId(null)}
                      className="min-h-[40px] rounded-xl border border-[#9CA3AF] bg-white px-3 py-1 text-sm font-bold text-[#111827]"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMsgId(msg.id)}
                    aria-label="Elimina questo messaggio"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-sm font-bold text-[#374151] hover:bg-[#FEE2E2] hover:text-[#7C2D12]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Elimina</span>
                  </button>
                )}
              </div>
            );
          }

          return (
            <div key={msg.id} className="space-y-2">
              {isWelcome && (
                <div className="space-y-1">
                  <h1
                    className={`font-serif font-bold leading-tight tracking-tight text-[#111827] ${
                      largeTextMode
                        ? 'text-[25px] sm:text-3xl'
                        : 'text-[22px] sm:text-3xl'
                    }`}
                  >
                    {authorName?.trim()
                      ? `Ciao ${authorName.trim()}, raccontami il tuo libro.`
                      : 'Raccontami il tuo libro.'}
                  </h1>
                  {onboardingCompleted && (
                    <p className="text-[14px] font-semibold text-[#374151]">
                      {getDisplayBookTitle(bookTitle)} · {PROJECT_FORMAT_LABELS[projectFormat]}
                      {dailyWritingFrequency ? ` · ${dailyWritingFrequency}` : ''}
                      {onOpenOnboarding && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={onOpenOnboarding}
                            className="font-bold text-[#1E3A8A] underline underline-offset-2"
                          >
                            Modifica impostazioni
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="max-w-[98%] space-y-2.5 text-[#111827]">
                <p
                  className={`whitespace-pre-wrap leading-[1.65] text-[#111827] ${
                    largeTextMode
                      ? 'text-[20px] sm:text-[21px]'
                      : 'text-[17px] sm:text-[19px]'
                  }`}
                >
                  {msg.content}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSpeakText(msg.content, msg.id)}
                    className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-4 py-1.5 text-[16px] font-bold transition-colors ${
                      isSpeaking
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-[#1E3A8A]/45 bg-[#EEF2FF] text-[#172554] hover:bg-[#E0E7FF]'
                    }`}
                  >
                    <Volume2
                      className={`h-5 w-5 ${isSpeaking ? 'text-white' : 'text-[#1E3A8A]'}`}
                      aria-hidden="true"
                    />
                    <span>{isSpeaking ? 'Ferma audio' : 'Ascolta'}</span>
                  </button>

                  {!isWelcome && (
                    isConfirmingDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMessage(msg.id);
                            setConfirmDeleteMsgId(null);
                          }}
                          className="min-h-[44px] rounded-xl bg-[#7C2D12] px-3.5 py-1.5 text-sm font-bold text-white"
                        >
                          Sì, elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(null)}
                          className="min-h-[44px] rounded-xl border border-[#9CA3AF] bg-white px-3.5 py-1.5 text-sm font-bold text-[#111827]"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMsgId(msg.id)}
                        aria-label="Elimina risposta"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#D6CEBE] bg-white px-3.5 py-1.5 text-sm font-bold text-[#374151] hover:border-[#7C2D12] hover:text-[#7C2D12]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Elimina</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Schermata iniziale super chiara stile Gemini: 3 grandi pulsanti facili */}
        {isFreshWelcome && (
          <div className="space-y-2 pt-0.5">
            <p className="text-[15px] font-bold text-[#374151]">
              Da dove vuoi iniziare oggi? Tocca una scelta:
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {EASY_STARTERS.map((item) => {
                const StarterIcon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => void onSendMessage(item.prompt)}
                    className={`flex min-h-[58px] items-center justify-between gap-3 rounded-2xl border-2 border-[#1E3A8A]/40 bg-white px-4 py-2.5 text-left font-bold text-[#111827] transition-colors hover:border-[#1E3A8A] hover:bg-[#EEF2FF] disabled:opacity-50 ${
                      largeTextMode ? 'text-[18px]' : 'text-[16px]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <StarterIcon
                        className="h-6 w-6 shrink-0 text-[#1E3A8A]"
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                  </button>
                );
              })}
            {onOpenFileImport && (
              <button
                type="button"
                onClick={onOpenFileImport}
                className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#14532D]/45 bg-[#F0FDF4] px-4 py-2.5 text-left font-bold text-[#14532D] transition-colors hover:border-[#14532D] hover:bg-[#DCFCE7] sm:col-span-3 ${
                  largeTextMode ? 'text-[18px]' : 'text-[16px]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FileUp className="h-6 w-6 shrink-0 text-[#14532D]" aria-hidden="true" />
                  <span>Ho già foto, lettere, PDF o file pronti (OCR)</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
              </button>
            )}
            {onOpenBookAgent && (
              <button
                type="button"
                onClick={onOpenBookAgent}
                className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#1E3A8A] bg-[#1E3A8A] px-4 py-2.5 text-left font-bold text-white transition-colors hover:bg-[#172554] sm:col-span-3 ${
                  largeTextMode ? 'text-[18px]' : 'text-[16px]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="h-6 w-6 shrink-0 text-white" aria-hidden="true" />
                  <span>Fai fare tutto all’Agente AI (capitoli, stile, KDP, NotebookLM)</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
              </button>
            )}
            </div>

            {activeQuickOptions && activeQuickOptions.options.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowPhaseGenres((p) => !p)}
                  className="min-h-[44px] text-[15px] font-bold text-[#172554] underline underline-offset-4"
                >
                  {showPhaseGenres
                    ? 'Nascondi generi di libro'
                    : 'Oppure scegli il tipo di libro (Autobiografia, Storia vera...)'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scelte rapide contestuali (nascoste al primo avvio finché non richieste, sempre visibili nei turni successivi) */}
        {activeQuickOptions &&
          activeQuickOptions.options.length > 0 &&
          (!isFreshWelcome || showPhaseGenres) && (
            <div className="space-y-2.5 pt-1">
              <p className="text-[15px] font-bold text-[#374151]">
                {activeQuickOptions.prompt || 'Oppure tocca una risposta veloce:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {activeQuickOptions.options.slice(0, 6).map((option) => {
                  const selected = selectedOptions.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        handleToggleOption(option, activeQuickOptions.multiSelect)
                      }
                      className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 py-2 text-[16px] font-bold transition-colors ${
                        selected
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                          : 'border-[#9CA3AF] bg-white text-[#111827] hover:border-[#1E3A8A]'
                      }`}
                    >
                      {selected && <Check className="h-4 w-4" aria-hidden="true" />}
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>

              {selectedOptions.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => void handleSendSelectedOptions()}
                    disabled={isLoading}
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[#14532D] px-5 py-2.5 text-[16px] font-bold text-white hover:bg-[#0F3F22]"
                  >
                    <span>Invia scelta ({selectedOptions.length})</span>
                  </button>
                </div>
              )}
            </div>
          )}

        {/* Capitoli dal vivo direttamente in Parla ("dove li vedo") */}
        {sortedChapters.length > 0 && (
          <div className="rounded-2xl border-2 border-[#1E3A8A]/25 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[16px] font-bold text-[#111827]">
                Capitoli nel tuo libro ({sortedChapters.length})
              </p>
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#14532D] bg-[#F0FDF4] px-3 py-1.5 text-sm font-bold text-[#14532D] hover:bg-[#DCFCE7]"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Nuovo capitolo</span>
              </button>
            </div>
            <div className="mt-2.5 space-y-2">
              {sortedChapters.slice(-2).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChapter(ch.id)}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-[#D6CEBE] bg-[#FAF8F4] px-3.5 py-2.5 text-left transition-colors hover:border-[#1E3A8A] hover:bg-[#EEF2FF]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172554]">
                      Capitolo {ch.order} · Apri e modifica
                    </p>
                    <p className="truncate font-serif text-[17px] font-bold text-[#111827]">
                      {ch.title}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {showPhaseConfirmBar && (
          <div className="rounded-2xl border-2 border-[#14532D]/40 bg-[#F0FDF4] p-4">
            <p className="text-base font-bold text-[#14532D]">
              Se questo riassunto è giusto, andiamo avanti insieme:
            </p>
            <button
              type="button"
              onClick={onConfirmAdvancePhase}
              className="mt-2.5 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#14532D] px-5 py-2.5 text-base font-bold text-white hover:bg-[#0F3F22] sm:w-auto"
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>
                {currentPhase < 7
                  ? `Sì, va bene — Passo ${currentPhase + 1}`
                  : 'Conferma Passo 7'}
              </span>
            </button>
          </div>
        )}

        {isLoading && (
          <div className="inline-flex items-center gap-2.5 py-2 text-[17px] font-bold text-[#1E3A8A]">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            <span>Sto pensando e aggiornando il tuo libro...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Zona inferiore: azioni chiare + barra unica microfono/testo */}
      <div className="shrink-0 space-y-2 pt-1">
        {(sortedChapters.length > 0 || canSuggestFullBook || userTurnsCount >= 1) && (
          <div className="flex flex-wrap items-center gap-2">
            {sortedChapters.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenChapter()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#1E3A8A]/45 bg-[#EEF2FF] px-3.5 py-1.5 text-[15px] font-bold text-[#172554]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Apri capitoli ({sortedChapters.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#1E3A8A]/45 bg-[#EEF2FF] px-3.5 py-1.5 text-[15px] font-bold text-[#172554]"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Crea capitolo</span>
              </button>
            )}

            {onOpenBookAgent && (
              <button
                type="button"
                onClick={onOpenBookAgent}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#1E3A8A] bg-[#1E3A8A] px-3.5 py-1.5 text-[15px] font-bold text-white hover:bg-[#172554]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Agente Completo</span>
              </button>
            )}

            {onOpenFileImport && (
              <button
                type="button"
                onClick={onOpenFileImport}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#14532D]/45 bg-[#F0FDF4] px-3.5 py-1.5 text-[15px] font-bold text-[#14532D] hover:bg-[#DCFCE7]"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Carica Foto / File</span>
              </button>
            )}

            {canSuggestFullBook && (
              <button
                type="button"
                onClick={() => void onBuildFullBook()}
                disabled={isBuildingFullBook || isLoading}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#14532D] px-3.5 py-1.5 text-[15px] font-bold text-white disabled:opacity-60"
              >
                {isBuildingFullBook ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Prepara intero libro</span>
              </button>
            )}

            {userTurnsCount >= 1 && !showPhaseConfirmBar && (
              <button
                type="button"
                onClick={() => void onRequestPhaseSummary()}
                disabled={isLoading}
                className="inline-flex min-h-[44px] items-center rounded-2xl border border-[#9CA3AF] bg-white px-3.5 py-1.5 text-[15px] font-bold text-[#111827] disabled:opacity-50"
              >
                Riassumi Passo {completedPhases.length < 7 ? currentPhase : 7}
              </button>
            )}

            {messages.length > 1 && (
              confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearMessages();
                      setConfirmClearAll(false);
                    }}
                    className="min-h-[44px] rounded-2xl bg-[#7C2D12] px-3.5 py-1.5 text-sm font-bold text-white"
                  >
                    Conferma svuota
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[44px] rounded-2xl border border-[#9CA3AF] bg-white px-3 py-1.5 text-sm font-bold text-[#111827]"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[#D6CEBE] bg-white px-3 py-1.5 text-sm font-bold text-[#374151] hover:border-[#7C2D12] hover:text-[#7C2D12]"
                >
                  <Eraser className="h-4 w-4" aria-hidden="true" />
                  <span>Svuota chat</span>
                </button>
              )
            )}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-[#7C2D12]/35 bg-[#FEF2F2] p-3 text-[15px] font-bold text-[#7C2D12]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <MobileVoiceComposer
          value={inputValue}
          onChange={setInputValue}
          onSubmit={() => void handleSubmitText()}
          isSubmitting={isLoading}
          autoReadReplies={autoReadReplies}
          onToggleAutoRead={onToggleAutoRead}
          submitLabel="Invia"
          largeTextMode={largeTextMode}
        />
      </div>
    </div>
  );
}
