'use client';

import React, { useState } from 'react';
import {
  BookCopy,
  BookOpen,
  Check,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  COVER_THEME_META,
  PROJECT_FORMAT_LABELS,
  getBookReadinessSummary,
  getDisplayAuthorName,
  getDisplayBookTitle,
  type ProjectState,
} from '@/lib/editorial';

interface BookLibraryModalProps {
  isOpen: boolean;
  books: ProjectState[];
  activeBookId: string;
  onClose: () => void;
  onSelectBook: (bookId: string) => void;
  onCreateNewBook: (withOnboarding: boolean) => void;
  onCreateNextSagaVolume: (sourceBookId: string) => void;
  onDeleteBook: (bookId: string) => void;
  onOpenOnboardingForActive: () => void;
}

export default function BookLibraryModal({
  isOpen,
  books,
  activeBookId,
  onClose,
  onSelectBook,
  onCreateNewBook,
  onCreateNextSagaVolume,
  onDeleteBook,
  onOpenOnboardingForActive,
}: BookLibraryModalProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-library-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border-2 border-[#D6CEBE] bg-[#FAF8F4]">
        <div className="flex items-center justify-between gap-4 border-b border-[#E5DEC9] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="book-library-title"
              className="font-serif text-2xl font-bold text-[#111827]"
            >
              I Miei Libri ({books.length})
            </h2>
            <p className="mt-0.5 text-[15px] text-[#374151]">
              Passa da un libro all’altro, crea una nuova opera o continua una saga.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria dei libri"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#D6CEBE] bg-white text-[#111827] hover:bg-[#F3EFE6]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Azioni principali libreria */}
        <div className="flex flex-wrap gap-2.5 border-b border-[#E5DEC9] bg-white px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => onCreateNewBook(true)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#14532D] px-4 py-2 text-[15px] font-bold text-white hover:bg-[#0F3F22]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Nuovo libro guidato</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateNewBook(false)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#1E3A8A] bg-white px-4 py-2 text-[15px] font-bold text-[#172554] hover:bg-[#EEF2FF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuovo libro rapido</span>
          </button>

          <button
            type="button"
            onClick={onOpenOnboardingForActive}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#D6CEBE] bg-[#FAF8F4] px-4 py-2 text-[15px] font-bold text-[#111827] hover:bg-[#F3EFE6]"
          >
            <BookOpen className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
            <span>Configura libro aperto</span>
          </button>
        </div>

        {/* Lista dinamica di tutti i libri */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 sm:px-6">
          {books.map((book) => {
            const isActive = book.id === activeBookId;
            const reg = book.registry;
            const title = getDisplayBookTitle(reg.bookWorkingTitle);
            const author = getDisplayAuthorName(reg.authorName);
            const readiness = getBookReadinessSummary(book);
            const themeMeta = COVER_THEME_META[reg.coverTheme || 'lapis'];
            const isConfirming = confirmDeleteId === book.id;

            return (
              <article
                key={book.id}
                className={`rounded-2xl border-2 p-4 transition-colors ${
                  isActive
                    ? 'border-[#1E3A8A] bg-[#EEF2FF]/65'
                    : 'border-[#D6CEBE] bg-white'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      aria-hidden="true"
                      className="mt-1 h-14 w-10 shrink-0 rounded-r-md rounded-l-xs border border-black/15 shadow-xs"
                      style={{ backgroundColor: themeMeta.bgHex }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-[#374151]">
                        <span className="text-[#172554]">
                          {PROJECT_FORMAT_LABELS[reg.projectFormat || 'libro_singolo']}
                        </span>
                        {reg.projectFormat === 'saga' && reg.seriesName && (
                          <span>
                            · {reg.seriesName} (Vol. {reg.volumeNumber || 1})
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-[#14532D]">
                            · <Check className="h-3.5 w-3.5" aria-hidden="true" /> Aperto ora
                          </span>
                        )}
                      </div>

                      <h3 className="mt-0.5 truncate font-serif text-xl font-bold text-[#111827]">
                        {title}
                      </h3>

                      <p className="mt-0.5 text-[14px] font-medium text-[#374151] tabular-nums">
                        {author} · {readiness.totalChapters}{' '}
                        {readiness.totalChapters === 1 ? 'capitolo' : 'capitoli'} ·{' '}
                        {readiness.totalWords} parole
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectBook(book.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-4 py-2 text-[14px] font-bold text-white hover:bg-[#172554]"
                      >
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        <span>Apri</span>
                      </button>
                    )}

                    {reg.projectFormat === 'saga' && (
                      <button
                        type="button"
                        onClick={() => onCreateNextSagaVolume(book.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#14532D] bg-[#F0FDF4] px-3.5 py-2 text-[14px] font-bold text-[#14532D] hover:bg-[#DCFCE7]"
                      >
                        <BookCopy className="h-4 w-4" aria-hidden="true" />
                        <span>+ Volume {(reg.volumeNumber || 1) + 1}</span>
                      </button>
                    )}

                    {books.length > 1 &&
                      (isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteBook(book.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] rounded-xl bg-[#7C2D12] px-3 py-1.5 text-[14px] font-bold text-white"
                          >
                            Conferma
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] rounded-xl border border-[#9CA3AF] bg-white px-3 py-1.5 text-[14px] font-bold text-[#111827]"
                          >
                            Annulla
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(book.id)}
                          aria-label={`Elimina libro ${title}`}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#D6CEBE] bg-white px-3 py-1.5 text-[14px] font-bold text-[#374151] hover:border-[#7C2D12] hover:text-[#7C2D12]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Elimina</span>
                        </button>
                      ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
