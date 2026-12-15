'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  Check,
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
  getDisplayBookTitle,
  type BookChapter,
  type ChatMessage,
  type InterviewPhaseId,
  type ProjectFormat,
} from '@/lib/editorial';
import BrandSpikeMark from './BrandSpikeMark';
import MobileVoiceComposer from './MobileVoiceComposer';

interface TalkAndCollectViewProps {
  authorName?: string;
  bookTitle?: string;
  projectFormat?: ProjectFormat;
  dailyWritingFrequency?: string;
  onboardingCompleted?: boolean;
  currentPhase?: InterviewPhaseId;
  completedPhases?: InterviewPhaseId[];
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
  onRequestPhaseSummary?: () => Promise<void>;
  onConfirmAdvancePhase?: () => void;
  onBuildFullBook: () => Promise<void>;
  onOpenChapter: (chapterId?: string) => void;
  onOpenNewChapterBuilder: () => void;
  onOpenOnboarding?: () => void;
  onOpenFileImport?: () => void;
  onOpenPhotoMemory?: () => void;
  onOpenBookAgent?: () => void;
  onOpenIdeas?: () => void;
  handsFreeMode?: boolean;
  onToggleHandsFree?: () => void;
  handsFreeListeningTrigger?: number;
  largeTextMode?: boolean;
}

const EASY_STARTERS = [
  {
    label: 'Racconto la mia storia',
    prompt: 'Vorrei raccontare la mia storia di vita, passo dopo passo.',
    icon: BookOpen,
  },
  {
    label: 'Un ricordo speciale',
    prompt: 'Voglio raccontarti un ricordo speciale che vorrei mettere nel libro.',
    icon: Heart,
  },
  {
    label: 'Fammi tu una domanda',
    prompt: 'Fammi tu una domanda semplice per aiutarmi a cominciare.',
    icon: HelpCircle,
  },
];

export default function TalkAndCollectView({
  authorName,
  bookTitle,
  onboardingCompleted = false,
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
  onBuildFullBook,
  onOpenChapter,
  onOpenNewChapterBuilder,
  onOpenOnboarding,
  onOpenFileImport,
  onOpenPhotoMemory,
  onOpenBookAgent,
  onOpenIdeas,
  handsFreeMode = false,
  onToggleHandsFree,
  handsFreeListeningTrigger = 0,
  largeTextMode = false,
}: TalkAndCollectViewProps) {
  const [inputValue, setInputValue] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const lastMessage = messages[messages.length - 1];
  const userTurnsCount = messages.filter((m) => m.role === 'user').length;
  const activeQuickOptions =
    lastMessage?.role === 'assistant' ? lastMessage.quickOptions : undefined;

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
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Conversazione semplice e calma */}
      <div
        aria-label="Taccuino vocale e conversazione per il libro"
        className="space-y-6"
      >
        {messages.map((msg, idx) => {
          const isAssistant = msg.role === 'assistant';
          const isSpeaking = speakingMessageId === msg.id;
          const isWelcome = idx === 0 && msg.id === 'msg-welcome';
          const isConfirmingDelete = confirmDeleteMsgId === msg.id;

          if (!isAssistant) {
            return (
              <div key={msg.id} className="flex flex-col items-end gap-1.5">
                <div className="max-w-[88%] rounded-2xl bg-[#EFE9DE] px-4 py-3 text-[#141413]">
                  <p
                    className={`whitespace-pre-wrap leading-[1.6] ${
                      largeTextMode ? 'text-[17px]' : 'text-[15.5px] sm:text-[16.5px]'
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
                      className="min-h-[44px] rounded-lg bg-[#8F2D2D] px-3 py-1 text-xs font-medium text-white"
                    >
                      Conferma elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMsgId(null)}
                      className="min-h-[44px] rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#141413]"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMsgId(msg.id)}
                    aria-label="Elimina questo messaggio"
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-0.5 text-xs text-[#4E4B45] hover:text-[#8F2D2D]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Elimina</span>
                  </button>
                )}
              </div>
            );
          }

          return (
            <div key={msg.id} className="space-y-4">
              {isWelcome && (
                <div className="space-y-2.5 pb-1 pt-2 sm:pt-4">
                  <div className="flex items-center gap-2.5">
                    <BrandSpikeMark size={26} className="text-[#7E3A1B]" />
                    <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#4E4B45]">
                      Taccuino Vocale del Libro
                    </span>
                  </div>
                  <h1
                    className={`font-serif font-normal leading-[1.08] tracking-[-0.025em] text-[#141413] [text-wrap:balance] ${
                      largeTextMode
                        ? 'text-4xl sm:text-[48px]'
                        : 'text-3xl sm:text-[42px]'
                    }`}
                  >
                    {authorName?.trim()
                      ? `Ciao ${authorName.trim()}, raccontami un ricordo o un’idea.`
                      : 'Raccontami il tuo libro, una nota alla volta.'}
                  </h1>
                  {(ideasCount > 0 || sortedChapters.length > 0 || onboardingCompleted) && (
                    <p className="text-xs font-medium text-[#4E4B45] sm:text-sm">
                      {getDisplayBookTitle(bookTitle)}
                      {ideasCount > 0 && onOpenIdeas && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={onOpenIdeas}
                            className="font-medium text-[#141413] underline decoration-[#E6DFD8] underline-offset-4 hover:text-[#7E3A1B]"
                          >
                            {ideasCount} {ideasCount === 1 ? 'appunto salvato' : 'appunti salvati'}
                          </button>
                        </>
                      )}
                      {sortedChapters.length > 0 && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={() => onOpenChapter()}
                            className="font-medium text-[#141413] underline decoration-[#E6DFD8] underline-offset-4 hover:text-[#7E3A1B]"
                          >
                            {sortedChapters.length}{' '}
                            {sortedChapters.length === 1 ? 'capitolo pronto' : 'capitoli pronti'}
                          </button>
                        </>
                      )}
                      {onboardingCompleted && onOpenOnboarding && (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={onOpenOnboarding}
                            className="font-medium text-[#7E3A1B] underline underline-offset-4 hover:text-[#6E3418]"
                          >
                            Impostazioni
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-start gap-3.5">
                {!isWelcome && (
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFE9DE]">
                    <BrandSpikeMark size={15} className="text-[#7E3A1B]" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2.5">
                  <p
                    className={`whitespace-pre-wrap leading-[1.7] text-[#252523] ${
                      largeTextMode
                        ? 'text-[17.5px] sm:text-[18.5px]'
                        : 'text-[16px] sm:text-[17px]'
                    }`}
                  >
                    {msg.content}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSpeakText(msg.content, msg.id)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors sm:text-[13px] ${
                        isSpeaking
                          ? 'border-[#7E3A1B] bg-[#7E3A1B] text-white'
                          : 'border-[#767066] bg-[#FAF9F5] text-[#3D3D3A] hover:bg-[#EFE9DE] hover:text-[#141413]'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{isSpeaking ? 'Ferma audio' : 'Ascolta'}</span>
                    </button>

                    {!isWelcome &&
                      (isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMessage(msg.id);
                              setConfirmDeleteMsgId(null);
                            }}
                            className="min-h-[44px] rounded-md bg-[#8F2D2D] px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Sì, elimina
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMsgId(null)}
                            className="min-h-[44px] rounded-md border border-[#767066] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#141413]"
                          >
                            Annulla
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(msg.id)}
                          aria-label="Elimina risposta"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 py-1 text-xs text-[#4E4B45] hover:text-[#8F2D2D]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Elimina</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Spunti iniziali immediati e zero gergo */}
        {isFreshWelcome && (
          <div className="space-y-3 border-t border-[#767066] pt-5">
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#4E4B45]">
              Tocca un’idea per iniziare, oppure parla qui sotto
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
                    className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-[#767066] bg-[#EFE9DE]/75 px-3.5 py-2.5 text-left font-medium text-[#141413] transition-colors hover:border-[#7E3A1B]/50 hover:bg-[#EFE9DE] disabled:opacity-50 ${
                      largeTextMode ? 'text-[16px]' : 'text-sm'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <StarterIcon
                        className="h-4 w-4 shrink-0 text-[#7E3A1B]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4E4B45]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {(onOpenFileImport || onOpenPhotoMemory || onOpenBookAgent) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {onOpenPhotoMemory && (
                  <button
                    type="button"
                    onClick={onOpenPhotoMemory}
                    className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#7E3A1B]/35 bg-[#FAF2EE] px-3.5 py-2 text-left text-sm font-medium text-[#141413] transition-colors hover:bg-[#F5E7E0]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Camera className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                      <span className="truncate">Racconta da una foto</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  </button>
                )}

                {onOpenFileImport && (
                  <button
                    type="button"
                    onClick={onOpenFileImport}
                    className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-left text-sm font-medium text-[#141413] transition-colors hover:bg-[#EFE9DE]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileUp className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                      <span className="truncate">Carica pagina o foglio</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4E4B45]" aria-hidden="true" />
                  </button>
                )}

                {onOpenBookAgent && (
                  <button
                    type="button"
                    onClick={onOpenBookAgent}
                    className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-left text-sm font-medium text-[#6E3418] transition-colors hover:bg-[#EFE9DE]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Sparkles className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                      <span className="truncate">Assistente completo</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Risposte veloci contestuali (solo durante la conversazione) */}
        {activeQuickOptions && activeQuickOptions.options.length > 0 && !isFreshWelcome && (
          <div className="space-y-2.5 border-t border-[#767066] pt-4">
            <p className="text-xs font-medium text-[#4E4B45] sm:text-sm">
              {activeQuickOptions.prompt || 'Oppure tocca una risposta veloce:'}
            </p>
            <div className="flex flex-wrap gap-2">
              {activeQuickOptions.options.slice(0, 4).map((option) => {
                const selected = selectedOptions.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() =>
                      handleToggleOption(option, activeQuickOptions.multiSelect)
                    }
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                        : 'border-[#767066] bg-[#FAF9F5] text-[#141413] hover:border-[#7E3A1B] hover:bg-[#EFE9DE]'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />}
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
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6E3418]"
                >
                  <span>Invia risposta ({selectedOptions.length})</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Capitoli dal vivo */}
        {sortedChapters.length > 0 && (
          <div className="rounded-xl border border-[#767066] bg-[#EFE9DE]/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#141413]">
                Capitoli pronti nel tuo libro ({sortedChapters.length})
              </p>
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#141413] hover:bg-white"
              >
                <PlusCircle className="h-3.5 w-3.5 text-[#7E3A1B]" aria-hidden="true" />
                <span>Nuovo capitolo</span>
              </button>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {sortedChapters.slice(-2).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenChapter(ch.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-left transition-colors hover:border-[#7E3A1B]"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium text-[#7E3A1B]">
                      Capitolo {ch.order} · Leggi e ascolta
                    </p>
                    <p className="truncate font-serif text-[17px] font-normal text-[#141413]">
                      {ch.title}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#4E4B45]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {isLoading && (
          <div className="inline-flex items-center gap-2.5 py-1 text-sm font-medium text-[#7E3A1B]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Metto in ordine e aggiorno il tuo libro...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Zona inferiore: azioni semplici + compositore vocale */}
      <div className="space-y-3 pt-1">
        {(sortedChapters.length > 0 || canSuggestFullBook || userTurnsCount >= 1) && (
          <div className="flex flex-wrap items-center gap-2">
            {sortedChapters.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenChapter()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#EFE9DE] px-3.5 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#E8E0D2] sm:text-sm"
              >
                <BookOpen className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                <span>Leggi i capitoli ({sortedChapters.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewChapterBuilder}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#EFE9DE] px-3.5 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#E8E0D2] sm:text-sm"
              >
                <PlusCircle className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                <span>Nuovo capitolo</span>
              </button>
            )}

            {canSuggestFullBook && (
              <button
                type="button"
                onClick={() => void onBuildFullBook()}
                disabled={isBuildingFullBook || isLoading}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#181715] px-4 py-1.5 text-xs font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-60 sm:text-sm"
              >
                {isBuildingFullBook ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                )}
                <span>Prepara i capitoli dagli appunti</span>
              </button>
            )}

            {messages.length > 1 &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearMessages();
                      setConfirmClearAll(false);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#8F2D2D] px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Conferma nuova chiacchierata
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#141413]"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#4E4B45] hover:text-[#8F2D2D] sm:text-sm"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nuova chiacchierata</span>
                </button>
              ))}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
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
          handsFreeMode={handsFreeMode}
          onToggleHandsFree={onToggleHandsFree}
          handsFreeListeningTrigger={handsFreeListeningTrigger}
          isAssistantSpeaking={Boolean(speakingMessageId)}
          placeholder="Tocca «Tocca e Parla» per dettare una nota veloce, oppure scrivi qui..."
          submitLabel="Invia"
          largeTextMode={largeTextMode}
        />
      </div>
    </div>
  );
}
