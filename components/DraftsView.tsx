'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Unlock,
  PenLine,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DRAFT_STATUS_LABELS,
  canEditDraft,
  type DraftEntry,
  type DraftStatus,
} from '@/lib/editorial';

interface DraftsViewProps {
  drafts: DraftEntry[];
  onCreateDraft: (title: string, content: string) => void;
  onUpdateDraft: (
    id: string,
    title: string,
    content: string,
    explicitUnlock?: boolean
  ) => void;
  onTransitionStatus: (
    id: string,
    nextStatus: DraftStatus,
    explicitUnlock?: boolean
  ) => void;
  onDeleteDraft: (id: string) => void;
}

type FilterTab = 'tutti' | DraftStatus;

export default function DraftsView({
  drafts,
  onCreateDraft,
  onUpdateDraft,
  onTransitionStatus,
  onDeleteDraft,
}: DraftsViewProps) {
  const [filter, setFilter] = useState<FilterTab>('tutti');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [pendingUnlockId, setPendingUnlockId] = useState<string | null>(null);

  const filtered =
    filter === 'tutti'
      ? drafts
      : drafts.filter((draft) => draft.status === filter);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onCreateDraft(newTitle.trim(), newContent.trim());
    setNewTitle('');
    setNewContent('');
    setShowNewForm(false);
  };

  const startEditing = (draft: DraftEntry) => {
    if (!canEditDraft(draft)) return;
    setEditingId(draft.id);
    setEditTitle(draft.title);
    setEditContent(draft.content);
  };

  const saveEdit = (id: string) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    onUpdateDraft(id, editTitle.trim(), editContent.trim());
    setEditingId(null);
  };

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'tutti', label: `Tutti (${drafts.length})` },
    {
      id: 'bozza',
      label: `Bozze (${drafts.filter((d) => d.status === 'bozza').length})`,
    },
    {
      id: 'proposta',
      label: `Proposte (${drafts.filter((d) => d.status === 'proposta').length})`,
    },
    {
      id: 'revisione',
      label: `In revisione (${drafts.filter((d) => d.status === 'revisione').length})`,
    },
    {
      id: 'approvata',
      label: `Approvati (${drafts.filter((d) => d.status === 'approvata').length})`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#D6CEBE] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Controllo dell&apos;autore
            </p>
            <h1 className="mt-1 font-serif text-2xl font-semibold text-[#1C1917] sm:text-3xl">
              Bozze, proposte e testi approvati
            </h1>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#44403C]">
              Qui teniamo sempre ben separati gli appunti in bozza, le proposte dell&apos;assistente,
              i testi in revisione e le versioni approvate da te. Un testo approvato resta protetto
              e non può essere cambiato senza il tuo permesso esplicito.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-base font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#172E6E]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>Nuova bozza</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-1 rounded-lg bg-[#F3EFE6] p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === tab.id
                  ? 'bg-white text-[#1C1917]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-[#1E3A8A] bg-white p-5 sm:p-6"
        >
          <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
            Scrivi una nuova bozza personale
          </h2>
          <div>
            <label
              htmlFor="new-draft-title"
              className="block text-sm font-semibold text-[#1C1917]"
            >
              Titolo o capitolo
            </label>
            <input
              id="new-draft-title"
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Es. Capitolo 1 — La casa di famiglia"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#D6CEBE] bg-[#FAF8F4] px-3 py-2 text-base text-[#1C1917]"
            />
          </div>
          <div>
            <label
              htmlFor="new-draft-content"
              className="block text-sm font-semibold text-[#1C1917]"
            >
              Testo in bozza
            </label>
            <textarea
              id="new-draft-content"
              rows={6}
              required
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Scrivi qui la tua bozza..."
              className="mt-1.5 w-full rounded-lg border border-[#D6CEBE] bg-[#FAF8F4] px-3 py-2 text-base leading-relaxed text-[#1C1917]"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-base font-semibold text-white hover:bg-[#172E6E]"
            >
              Salva come bozza
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[44px] rounded-lg border border-[#D6CEBE] bg-white px-5 py-2 text-base font-medium text-[#1C1917] hover:bg-[#F3EFE6]"
            >
              Annulla
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5DEC9] bg-white p-6 text-base text-[#57534E]">
          Non ci sono testi in questa sezione. Puoi creare una nuova bozza oppure chiedere
          all&apos;assistente di preparare una proposta partendo dalle tue idee o dalla tua intervista.
        </div>
      ) : (
        <div className="space-y-4">
          {[...filtered].reverse().map((draft) => {
            const isApproved = draft.status === 'approvata';
            const isEditing = editingId === draft.id;

            return (
              <article
                key={draft.id}
                className={`rounded-xl border p-5 sm:p-6 ${
                  isApproved
                    ? 'border-[#166534]/40 bg-[#F0FDF4]/60'
                    : 'border-[#D6CEBE] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#57534E]">
                      <span
                        className={
                          isApproved
                            ? 'font-semibold text-[#166534]'
                            : draft.status === 'proposta'
                              ? 'font-semibold text-[#1E3A8A]'
                              : 'font-semibold text-[#1C1917]'
                        }
                      >
                        {isApproved && 'Versione approvata e protetta'}
                        {!isApproved && DRAFT_STATUS_LABELS[draft.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Aggiornato il{' '}
                        {new Date(draft.updatedAt).toLocaleDateString('it-IT')}
                      </span>
                    </p>

                    {!isEditing && (
                      <h2 className="mt-1 font-serif text-xl font-semibold text-[#1C1917]">
                        {draft.title}
                      </h2>
                    )}
                  </div>

                  {isApproved ? (
                    <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#166534]">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Protetto</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startEditing(draft)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D6CEBE] bg-[#FAF8F4] px-3 py-1.5 text-sm font-medium text-[#1C1917] hover:border-[#1E3A8A]"
                        >
                          <PenLine className="h-4 w-4" aria-hidden="true" />
                          <span>Modifica</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteDraft(draft.id)}
                        aria-label={`Elimina '${draft.title}'`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5DEC9] bg-white text-[#57534E] hover:border-[#9A3412] hover:text-[#9A3412]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-4 space-y-3">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Modifica titolo testo"
                      className="min-h-[44px] w-full rounded-lg border border-[#1E3A8A] bg-white px-3 py-2 text-base font-medium text-[#1C1917]"
                    />
                    <textarea
                      rows={6}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      aria-label="Modifica contenuto testo"
                      className="w-full rounded-lg border border-[#1E3A8A] bg-white px-3 py-2 text-base leading-relaxed text-[#1C1917]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(draft.id)}
                        className="min-h-[44px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white"
                      >
                        Salva modifiche
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] rounded-lg border border-[#D6CEBE] bg-white px-4 py-2 text-sm font-medium text-[#1C1917]"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-[#1C1917]">
                    {draft.content}
                  </p>
                )}

                {!isEditing && (
                  <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E5DEC9] pt-4">
                    {!isApproved ? (
                      <>
                        {draft.status !== 'revisione' && (
                          <button
                            type="button"
                            onClick={() =>
                              onTransitionStatus(draft.id, 'revisione')
                            }
                            className="min-h-[44px] rounded-lg border border-[#D6CEBE] bg-[#FAF8F4] px-4 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE6]"
                          >
                            Metti in revisione
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onTransitionStatus(draft.id, 'approvata')
                          }
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#166534] px-5 py-2 text-sm font-semibold text-white hover:bg-[#14532D]"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Approva questa versione</span>
                        </button>
                      </>
                    ) : pendingUnlockId === draft.id ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm font-medium text-[#1C1917]">
                          Vuoi davvero sbloccare questo testo approvato per modificarlo?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onTransitionStatus(draft.id, 'revisione', true);
                            setPendingUnlockId(null);
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#9A3412] px-4 py-1.5 text-sm font-semibold text-white"
                        >
                          <Unlock className="h-4 w-4" aria-hidden="true" />
                          <span>Sì, sblocca per revisione</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingUnlockId(null)}
                          className="min-h-[40px] rounded-lg border border-[#D6CEBE] bg-white px-3 py-1.5 text-sm font-medium text-[#1C1917]"
                        >
                          Lascia protetto
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingUnlockId(draft.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D6CEBE] bg-white px-4 py-1.5 text-sm font-medium text-[#1C1917] hover:border-[#9A3412]"
                      >
                        <Unlock className="h-4 w-4" aria-hidden="true" />
                        <span>Autorizza modifica di questo testo approvato</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
