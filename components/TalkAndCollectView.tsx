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
    label: 'Fammi una domanda',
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
  largeTextMode = false,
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
    if (messages.length > 1) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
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
    <div className="space-y-4">
      {/* Conversazione calma e leggibile */}
      <div
        aria-label="Conversazione guidata per il libro"
        className="space-y-3.5"
      >
        {messages.map((msg, idx) => {
          const isAssistant = msg.role === 'assistant';
          const isSpeaking = speakingMessageId === msg.id;
          const isWelcome = idx === 0 && msg.id === 'msg-welcome';
          const isConfirmingDelete = confirmDeleteMsgId === msg.id;

          if (!isAssistant) {
            return (
              <div key={msg.id} className="flex flex-col items-end gap-1">
                <div className="max-w-[88%] rounded-2xl bg-[#2B4C7E] px-4 py-2.5 text-white">
                  <p
                    className={`whitespace-pre-wrap leading-[1.6] ${
                      largeTextMode ? 'text-[17px]' : 'text-[15px]'
                    }`}
                  >
                    {msg.content}
                  </p>
                </div>

                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMessage(msg.id);
                        setConfirmDeleteMsgId(null);
                      }}
                      className="min-h-[34px] rounded-lg bg-[#8C3B24] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Conferma elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMsgId(null)}
                      className="min-h-[34px] rounded-lg border border-[#D8CFC0] bg-[#FCFBF7] px-2.5 py-1 text-xs font-semibold text-[#292524]"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMsgId(msg.id)}
                    aria-label="Elimina questo messaggio"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-[#78716C] hover:text-[#8C3B24]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                    className={`font-serif font-semibold leading-snug tracking-tight text-[#292524] ${
                      largeTextMode
                        ? 'text-2xl sm:text-3xl'
                        : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {authorName?.trim()
                      ? `Ciao ${authorName.trim()}, raccontami il tuo libro.`
                      : 'Raccontami il tuo libro.'}
                  </h1>
                  {onboardingCompleted && (
                    <p className="text-xs font-medium text-[#57534E] sm:text-sm">
                      {getDisplayBookTitle(bookTitle)} · {PROJECT_FORMAT_LABELS[projectFormat]}
                      {dailyWritingFrequency ? ` · ${dailyWritingFrequency}` : ''}
                      {onOpenOnboarding && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={onOpenOnboarding}
                            className="font-semibold text-[#2B4C7E] underline underline-offset-2"
                          >
                            Modifica
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] px-4 py-3.5 text-[#292524]">
                <p
                  className={`whitespace-pre-wrap leading-[1.65] text-[#292524] ${
                    largeTextMode
                      ? 'text-[17px] sm:text-[18px]'
                      : 'text-[15px] sm:text-[16px]'
                  }`}
                >
                  {msg.content}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSpeakText(msg.content, msg.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors sm:text-sm ${
                      isSpeaking
                        ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                        : 'border-[#D8CFC0] bg-[#F6F2EA] text-[#2B4C7E] hover:bg-[#EDF2F8]'
                    }`}
                  >
                    <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{isSpeaking ? 'Ferma audio' : 'Ascolta'}</span>
                  </button>

                  {!isWelcome && (
                    isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMessage(msg.id);
                            setConfirmDeleteMsgId(null);
                          }}
                          className="min-h-[36px] rounded-lg bg-[#8C3B24] px-3 py-1 text-xs font-semibold text-white"
                        >
                          Sì, elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(null)}
                          className="min-h-[36px] rounded-lg border border-[#D8CFC0] bg-white px-3 py-1 text-xs font-semibold text-[#292524]"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMsgId(msg.id)}
                        aria-label="Elimina risposta"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#78716C] hover:text-[#8C3B24]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Elimina</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Avvio rapido essenziale e riposante */}
        {isFreshWelcome && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
              Da dove vuoi iniziare oggi?
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {EASY_STARTERS.map((item) => {
                const StarterIcon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => void onSendMessage(item.prompt)}
                    className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2.5 text-left font-semibold text-[#292524] transition-colors hover:border-[#2B4C7E] hover:bg-[#EDF2F8]/55 disabled:opacity-50 ${
                      largeTextMode ? 'text-[16px]' : 'text-sm'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <StarterIcon
                        className="h-4 w-4 shrink-0 text-[#2B4C7E]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#78716C]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {(onOpenFileImport || onOpenBookAgent) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {onOpenFileImport && (
                  <button
                    type="button"
                    onClick={onOpenFileImport}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#2F6649]/30 bg-[#EDF5F0] px-3.5 py-2 text-left text-sm font-semibold text-[#2F6649] transition-colors hover:border-[#2F6649]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Carica foto, PDF o file (OCR)</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )}

                {onOpenBookAgent && (
                  <button
                    type="button"
                    onClick={onOpenBookAgent}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#2B4C7E]/30 bg-[#EDF2F8] px-3.5 py-2 text-left text-sm font-semibold text-[#2B4C7E] transition-colors hover:border-[#2B4C7E]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Agente AI tuttofare</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {activeQuickOptions && activeQuickOptions.options.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowPhaseGenres((p) => !p)}
                  className="min-h-[36px] text-xs font-semibold text-[#2B4C7E] underline underline-offset-4 sm:text-sm"
                >
                  {showPhaseGenres
                    ? 'Nascondi tipi di libro'
                    : 'Scegli il genere del libro (Autobiografia, Storia vera...)'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scelte rapide contestuali */}
        {activeQuickOptions &&
          activeQuickOptions.options.length > 0 &&
          (!isFreshWelcome || showPhaseGenres) && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-[#57534E] sm:text-sm">
                {activeQuickOptions.prompt || 'Oppure tocca una risposta veloce:'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeQuickOptions.options.slice(0, 6).map((option) => {
                  const selected = selectedOptions.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        handleToggleOption(option, activeQuickOptions.multiSelect)
                      }
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                        selected
                          ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                          : 'border-[#D8CFC0] bg-[#FCFBF7] text-[#292524] hover:border-[#2B4C7E]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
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
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-white hover:bg-[#245039]"
                  >
                    <span>Invia scelta ({selectedOptions.length})</span>
                  </button>
                </div>
              )}
            </div>
          )}

        {/* Capitoli dal vivo */}
        {sortedChapters.length > 0 && (
          <div className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#292524]">
                Capitoli nel libro ({sortedChapters.length})
              </p>
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#2F6649]/35 bg-[#EDF5F0] px-2.5 py-1 text-xs font-semibold text-[#2F6649]"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nuovo capitolo</span>
              </button>
            </div>
            <div className="mt-2 space-y-1.5">
              {sortedChapters.slice(-2).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChapter(ch.id)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] px-3 py-2 text-left transition-colors hover:border-[#2B4C7E]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#2B4C7E]">
                      Capitolo {ch.order} · Apri
                    </p>
                    <p className="truncate font-serif text-sm font-semibold text-[#292524]">
                      {ch.title}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#78716C]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {showPhaseConfirmBar && (
          <div className="rounded-2xl border border-[#2F6649]/30 bg-[#EDF5F0] p-3.5">
            <p className="text-sm font-semibold text-[#2F6649]">
              Se questo riassunto è giusto, andiamo avanti insieme:
            </p>
            <button
              type="button"
              onClick={onConfirmAdvancePhase}
              className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-white hover:bg-[#245039] sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {currentPhase < 7
                  ? `Sì, va bene — Passo ${currentPhase + 1}`
                  : 'Conferma Passo 7'}
              </span>
            </button>
          </div>
        )}

        {isLoading && (
          <div className="inline-flex items-center gap-2 py-1 text-sm font-semibold text-[#2B4C7E]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Sto scrivendo e aggiornando il libro...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Zona inferiore: azioni compatte + compositore vocale */}
      <div className="space-y-2 pt-1">
        {(sortedChapters.length > 0 || canSuggestFullBook || userTurnsCount >= 1) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {sortedChapters.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenChapter()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#2B4C7E]/30 bg-[#EDF2F8] px-3 py-1 text-xs font-semibold text-[#2B4C7E] sm:text-sm"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Capitoli ({sortedChapters.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#2B4C7E]/30 bg-[#EDF2F8] px-3 py-1 text-xs font-semibold text-[#2B4C7E] sm:text-sm"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nuovo capitolo</span>
              </button>
            )}

            {canSuggestFullBook && (
              <button
                type="button"
                onClick={() => void onBuildFullBook()}
                disabled={isBuildingFullBook || isLoading}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 sm:text-sm"
              >
                {isBuildingFullBook ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Prepara libro</span>
              </button>
            )}

            {userTurnsCount >= 1 && !showPhaseConfirmBar && (
              <button
                type="button"
                onClick={() => void onRequestPhaseSummary()}
                disabled={isLoading}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1 text-xs font-semibold text-[#292524] disabled:opacity-50 sm:text-sm"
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
                    className="min-h-[38px] rounded-xl bg-[#8C3B24] px-3 py-1 text-xs font-semibold text-white"
                  >
                    Conferma svuota
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[38px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-2.5 py-1 text-xs font-semibold text-[#292524]"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#8C3B24]"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Svuota chat</span>
                </button>
              )
            )}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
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
