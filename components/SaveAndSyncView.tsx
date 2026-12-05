'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  BookMarked,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Info,
  Loader2,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
  UserPlus,
} from 'lucide-react';
import {
  FACT_TYPE_LABELS,
  IDEA_CATEGORY_LABELS,
  buildKdpPublishingMetadata,
  buildNotebookLMSourcesText,
  buildPrintableBookHtml,
  buildProjectExportText,
  getBookReadinessSummary,
  getBookFileSlug,
  getDisplayBookTitle,
  type ProjectState,
  type ToneCheckResult,
} from '@/lib/editorial';
import { type LinkedGoogleDriveInfo } from '@/lib/googleDrive';
import { type NotebookLmNotebookSummary } from '@/lib/notebooklmMcp';
import { printHtmlDocumentSafely } from '@/lib/printBook';
import PWAInstallButton from './PWAInstallButton';

export interface LinkedNotebookLmInfo {
  notebookName: string;
  displayName: string;
  notebookUrl: string;
  lastSyncedAt: string;
  totalSourcesCount: number;
}

interface SaveAndSyncViewProps {
  projectState: ProjectState;
  userEmail: string | null;
  isOwner: boolean;
  isSyncingAuth: boolean;
  syncFeedback: string | null;
  syncError: string | null;
  hasGoogleToken: boolean;
  linkedDriveFolder: LinkedGoogleDriveInfo | null;
  isSyncingDrive: boolean;
  driveFeedback: string | null;
  driveError: string | null;
  linkedNotebook: LinkedNotebookLmInfo | null;
  notebookList: NotebookLmNotebookSummary[];
  isSyncingNotebookLm: boolean;
  notebookLmFeedback: string | null;
  notebookLmError: string | null;
  toneCheckResult: ToneCheckResult | null;
  isCheckingTone: boolean;
  toneCheckError: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onConnectGoogleDrive: () => Promise<void>;
  onSyncToGoogleDrive: () => Promise<void>;
  onConnectNotebookLm: () => Promise<void>;
  onSyncToNotebookLm: (selectedNotebookName?: string) => Promise<void>;
  onRefreshNotebooks: () => void;
  onAddCollaborator: (email: string) => Promise<void>;
  onRemoveCollaborator: (email: string) => Promise<void>;
  onCheckTone: () => Promise<void>;
  onDeleteIdea: (id: string) => void;
  onRequestReset: () => void;
  onOpenFileImport?: () => void;
}

export default function SaveAndSyncView({
  projectState,
  userEmail,
  isOwner,
  isSyncingAuth,
  syncFeedback,
  syncError,
  hasGoogleToken,
  linkedDriveFolder,
  isSyncingDrive,
  driveFeedback,
  driveError,
  linkedNotebook,
  notebookList,
  isSyncingNotebookLm,
  notebookLmFeedback,
  notebookLmError,
  toneCheckResult,
  isCheckingTone,
  toneCheckError,
  onSignInGoogle,
  onSignOut,
  onConnectGoogleDrive,
  onSyncToGoogleDrive,
  onConnectNotebookLm,
  onSyncToNotebookLm,
  onRefreshNotebooks,
  onAddCollaborator,
  onRemoveCollaborator,
  onCheckTone,
  onDeleteIdea,
  onRequestReset,
  onOpenFileImport,
}: SaveAndSyncViewProps) {
  const [copiedMode, setCopiedMode] = useState<'all' | 'sources' | null>(null);
  const [copiedKdpField, setCopiedKdpField] = useState<string | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [printMessage, setPrintMessage] = useState<string | null>(null);
  const [collabEmail, setCollabEmail] = useState('');
  const [showAdvancedSources, setShowAdvancedSources] = useState(false);
  const [confirmDeleteIdeaId, setConfirmDeleteIdeaId] = useState<string | null>(null);
  const [selectedNotebookName, setSelectedNotebookName] = useState<string>('');
  const [confirmNotebookSyncOpen, setConfirmNotebookSyncOpen] = useState(false);
  const [confirmDriveSyncOpen, setConfirmDriveSyncOpen] = useState(false);

  const reg = projectState.registry;
  const readiness = getBookReadinessSummary(projectState);
  const kdpMeta = buildKdpPublishingMetadata(projectState);
  const totalTextsCount =
    projectState.chapters.length + projectState.ideas.length + projectState.drafts.length;

  const handleCopyKdpField = async (fieldId: string, value: string) => {
    if (!value.trim()) return;
    setClipboardError(null);
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKdpField(fieldId);
      window.setTimeout(() => setCopiedKdpField(null), 2200);
    } catch {
      setClipboardError(
        'Questo browser blocca la copia automatica negli appunti: seleziona il testo o usa i pulsanti di download.'
      );
    }
  };

  const handleCopy = async (mode: 'all' | 'sources') => {
    setClipboardError(null);
    const content =
      mode === 'all'
        ? buildProjectExportText(projectState, 'txt')
        : buildNotebookLMSourcesText(projectState);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2600);
    } catch {
      setClipboardError(
        'Impossibile copiare automaticamente negli appunti su questo dispositivo. Usa il pulsante di scaricamento.'
      );
    }
  };

  const handleDownloadText = (
    content: string,
    filename: string,
    mime = 'text/plain;charset=utf-8'
  ) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDirectPrintPdf = () => {
    setPrintMessage(null);
    const html = buildPrintableBookHtml(projectState);
    const started = printHtmlDocumentSafely(html);
    if (!started) {
      handleDownloadText(
        html,
        `${getBookFileSlug(reg.bookWorkingTitle)}-pronto-stampa.html`,
        'text/html;charset=utf-8'
      );
      setPrintMessage(
        'Ho scaricato il file pronto da stampare: aprilo e scegli Stampa > Salva come PDF.'
      );
    }
  };

  const handleAddCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = collabEmail.trim().toLowerCase();
    if (!clean) return;
    await onAddCollaborator(clean);
    setCollabEmail('');
  };

  return (
    <div className="space-y-4">
      {/* 0. Icona facile sul telefono (PWA) + Modalità Autore / Familiare */}
      <section className="rounded-2xl border border-[#2B4C7E]/25 bg-[#EDF2F8]/80 p-4 sm:p-5">
        <div className="space-y-2.5">
          <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
            Autore e Aiutante di Famiglia
          </h2>
          <p className="text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
            <strong className="text-[#292524]">Chi scrive (Autore):</strong> può raccontare tutto a voce nella scheda <strong className="text-[#292524]">Parla</strong> e ascoltare ogni capitolo.{' '}
            <strong className="text-[#292524]">Chi aiuta (Nipote o familiare):</strong> da qui salva su Google Drive, invia a NotebookLM o prepara Amazon KDP sempre dopo la conferma dell&apos;autore.
          </p>
          <div className="pt-1">
            <PWAInstallButton variant="card" />
          </div>
        </div>
      </section>

      {/* 1. Stato del libro + Stampa e PDF in 1 tocco */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <h1 className="font-serif text-xl font-bold text-[#292524] sm:text-2xl">
          Salva, Stampa e Pubblica
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
          Il tuo libro è già salvato su questo dispositivo. Da qui puoi stamparlo, salvarlo in PDF oppure scaricare una copia completa.
        </p>

        {/* Riepilogo numeri reali del libro */}
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">Capitoli</dt>
            <dd className="mt-0.5 font-serif text-xl font-bold text-[#292524] tabular-nums">
              {readiness.totalChapters}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">Confermati</dt>
            <dd className="mt-0.5 font-serif text-xl font-bold text-[#2F6649] tabular-nums">
              {readiness.approvedChapters}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">Parole scritte</dt>
            <dd className="mt-0.5 font-serif text-xl font-bold text-[#292524] tabular-nums">
              {readiness.totalWords}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">Pagine stimate</dt>
            <dd className="mt-0.5 font-serif text-xl font-bold text-[#2B4C7E] tabular-nums">
              {readiness.estimatedPrintPages}
            </dd>
          </div>
        </dl>

        {readiness.chaptersWithMissingDetails > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#8C3B24]/25 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Hai ancora {readiness.chaptersWithMissingDetails}{' '}
              {readiness.chaptersWithMissingDetails === 1 ? 'capitolo' : 'capitoli'} con dettagli da confermare. Puoi comunque stampare o controllare in <strong>Il Mio Libro</strong>.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDirectPrintPdf}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#2F6649] px-4 py-2.5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#245039] sm:col-span-2 sm:text-[15px]"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Stampa o Salva PDF ora</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleDownloadText(
                buildPrintableBookHtml(projectState),
                `${getBookFileSlug(reg.bookWorkingTitle)}-pronto-stampa.html`,
                'text/html;charset=utf-8'
              )
            }
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#2F6649]/40 bg-[#EDF5F0] px-4 py-2 text-sm font-semibold text-[#2F6649] transition-colors hover:bg-[#E1EFE6] sm:col-span-2"
          >
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Scarica file impaginato per stampa (.html)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleDownloadText(
                buildProjectExportText(projectState, 'txt'),
                `${getBookFileSlug(reg.bookWorkingTitle)}.txt`
              )
            }
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E3A63]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Scarica testo (.txt)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleDownloadText(
                buildProjectExportText(projectState, 'md'),
                `${getBookFileSlug(reg.bookWorkingTitle)}.md`
              )
            }
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#2B4C7E] transition-colors hover:bg-[#EDF2F8]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Scarica testo ordinato (.md)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy('all')}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-4 py-2 text-sm font-semibold text-[#292524] transition-colors hover:bg-[#EFEAE0] sm:col-span-2"
          >
            {copiedMode === 'all' ? (
              <>
                <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                <span>Tutto copiato negli appunti!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copia tutto negli appunti</span>
              </>
            )}
          </button>
        </div>

        {clipboardError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-semibold text-[#8C3B24]"
          >
            {clipboardError}
          </p>
        )}

        {printMessage && (
          <p className="mt-3 rounded-xl border border-[#2B4C7E]/25 bg-[#EDF2F8] p-3 text-sm font-medium text-[#2B4C7E]">
            {printMessage}
          </p>
        )}

        {/* Guida semplicissima in 3 passi per pubblicare davvero */}
        <div className="mt-4 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4">
          <p className="text-sm font-semibold text-[#292524] sm:text-[15px]">
            Come pubblicare il tuo libro in 3 passi facili:
          </p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[#57534E]">
            <li>
              Usa la scheda <strong className="text-[#292524]">Salva su Google Drive</strong> qui sotto per creare subito Google Doc, PDF formato stampa (6&quot; × 9&quot;) e Copertina PNG nella tua cartella Google Drive.
            </li>
            <li>
              Oppure tocca <strong className="text-[#292524]">Stampa o Salva PDF ora</strong> qui sopra e scarica la copertina da <strong className="text-[#292524]">Il Mio Libro &gt; Copertina</strong>.
            </li>
            <li>
              Apri <strong className="text-[#292524]">Amazon KDP</strong> qui sotto, copia i campi pronti e carica il PDF e la Copertina dalla tua cartella Google Drive.
            </li>
          </ol>
        </div>
      </section>

      {/* 2. Sincronizzazione tra Telefono e Computer */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
              Collega Telefono e Computer (salvataggio online)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
              Se accedi con il tuo account Google qui e sul computer di casa, il libro resta uguale e aggiornato su entrambi.
            </p>
          </div>
        </div>

        {syncFeedback && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#2F6649]/25 bg-[#EDF5F0] p-3 text-sm font-medium text-[#2F6649]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
        )}

        {!userEmail ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              disabled={isSyncingAuth}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#1E3A63] disabled:opacity-60 sm:w-auto sm:text-[15px]"
            >
              {isSyncingAuth ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Collegamento in corso...</span>
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                  <span>Accedi con Google per sincronizzare</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#2F6649]">
                  Collegato e salvato online
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#292524] sm:text-[15px]">{userEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#EFEAE0]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Esci</span>
              </button>
            </div>

            {isOwner && (
              <div className="rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
                <p className="text-sm font-semibold text-[#292524]">
                  Chi può aiutarti dal suo computer (massimo 5 email Google)
                </p>
                <form
                  onSubmit={(e) => void handleAddCollab(e)}
                  className="mt-2.5 flex flex-col gap-2 sm:flex-row"
                >
                  <label htmlFor="collab-email-input" className="sr-only">
                    Email Google dell’aiutante
                  </label>
                  <input
                    id="collab-email-input"
                    type="email"
                    value={collabEmail}
                    onChange={(e) => setCollabEmail(e.target.value)}
                    placeholder="Es. figlio@gmail.com"
                    className="min-h-[42px] flex-1 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-sm text-[#292524] sm:text-[15px]"
                  />
                  <button
                    type="submit"
                    disabled={!collabEmail.trim() || reg.collaboratorEmails.length >= 5}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-semibold text-[#FCFBF7] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Aggiungi</span>
                  </button>
                </form>

                {reg.collaboratorEmails.length > 0 && (
                  <ul className="mt-2.5 space-y-2">
                    {reg.collaboratorEmails.map((email) => (
                      <li
                        key={email}
                        className="flex min-h-[42px] items-center justify-between rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-medium text-[#292524]"
                      >
                        <span className="truncate">{email}</span>
                        <button
                          type="button"
                          onClick={() => void onRemoveCollaborator(email)}
                          aria-label={`Rimuovi ${email}`}
                          className="ml-3 min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#8C3B24] hover:bg-[#FAF0EC]"
                        >
                          Rimuovi
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2b. Salvataggio su Google Drive e Google Docs (PDF + Copertina) */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
              Salva su Google Drive e Google Docs (PDF + Copertina)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
              Crea e aggiorna la tua cartella su Google Drive («{getDisplayBookTitle(reg.bookWorkingTitle)}») con il libro modificabile su <strong className="text-[#292524]">Google Docs</strong>, il <strong className="text-[#292524]">PDF pronto per Amazon KDP</strong> e la <strong className="text-[#292524]">Copertina PNG ad alta risoluzione</strong>.
            </p>
          </div>
        </div>

        {driveFeedback && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#2F6649]/25 bg-[#EDF5F0] p-3 text-sm font-medium text-[#2F6649]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{driveFeedback}</span>
          </div>
        )}

        {driveError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{driveError}</span>
          </div>
        )}

        {linkedDriveFolder && (
          <div className="mt-4 space-y-2.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#2F6649]">
                  Cartella su Google Drive pronta
                </p>
                <p className="mt-0.5 truncate font-serif text-base font-bold text-[#292524]">
                  {linkedDriveFolder.folderName}
                </p>
              </div>
              <a
                href={linkedDriveFolder.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8]"
              >
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
                <span>Apri cartella Google Drive</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {(linkedDriveFolder.docFile ||
              linkedDriveFolder.pdfFile ||
              linkedDriveFolder.coverFile) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {linkedDriveFolder.docFile && (
                  <a
                    href={linkedDriveFolder.docFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-medium text-[#2B4C7E] hover:bg-[#EDF2F8]"
                  >
                    <FileText className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
                    <span>Apri Google Doc</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
                {linkedDriveFolder.pdfFile && (
                  <a
                    href={linkedDriveFolder.pdfFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-medium text-[#2F6649] hover:bg-[#EDF5F0]"
                  >
                    <Printer className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                    <span>Apri PDF per Amazon KDP</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
                {linkedDriveFolder.coverFile && (
                  <a
                    href={linkedDriveFolder.coverFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-medium text-[#292524] hover:bg-[#EFEAE0]"
                  >
                    <ImageIcon className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
                    <span>Apri Copertina PNG</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {!userEmail || !hasGoogleToken ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void onConnectGoogleDrive()}
              disabled={isSyncingDrive}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#1E3A63] disabled:opacity-60 sm:w-auto sm:text-[15px]"
            >
              {isSyncingDrive ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Collegamento a Google Drive...</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {userEmail
                      ? 'Attiva permessi Google Drive'
                      : 'Collega Google Drive'}
                  </span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-4">
            {confirmDriveSyncOpen ? (
              <div className="rounded-xl border border-[#2B4C7E]/35 bg-[#EDF2F8] p-4">
                <p className="text-sm font-semibold text-[#292524] sm:text-[15px]">
                  Conferma salvataggio su Google Drive
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
                  Stai per salvare o aggiornare nella tua cartella Google Drive («{getDisplayBookTitle(reg.bookWorkingTitle)}»): il documento modificabile su Google Docs, il PDF impaginato per Amazon KDP, la copertina ad alta risoluzione (1600×2400 PNG) e la copia di testo. Vuoi procedere?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDriveSyncOpen(false);
                      void onSyncToGoogleDrive();
                    }}
                    disabled={isSyncingDrive}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-semibold text-[#FCFBF7] hover:bg-[#1E3A63]"
                  >
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>Sì, salva tutto su Google Drive</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDriveSyncOpen(false)}
                    className="min-h-[42px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#292524]"
                  >
                    Annulla
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDriveSyncOpen(true)}
                disabled={isSyncingDrive}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#1E3A63] disabled:opacity-60 sm:w-auto sm:text-[15px]"
              >
                {isSyncingDrive ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Salvataggio su Google Drive in corso...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>Salva libro, PDF e copertina su Google Drive</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2c. Collegamento diretto a Google NotebookLM (MCP) */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <BookMarked className="mt-0.5 h-5 w-5 shrink-0 text-[#2F6649]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
              Collegamento diretto a Google NotebookLM
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
              Invia automaticamente la scheda, i ricordi e i capitoli (inclusi quelli estratti con OCR da foto, PDF e file Word) nel tuo taccuino Google NotebookLM (con il tuo permesso e con account Google personale @gmail.com).
            </p>
            {onOpenFileImport && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onOpenFileImport}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#2F6649]/35 bg-[#EDF5F0] px-3.5 py-2 text-sm font-semibold text-[#2F6649] hover:bg-[#E1EFE6]"
                >
                  <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Carica foto, PDF o file da analizzare (OCR)</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {notebookLmFeedback && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#2F6649]/25 bg-[#EDF5F0] p-3 text-sm font-medium text-[#2F6649]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notebookLmFeedback}</span>
          </div>
        )}

        {notebookLmError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notebookLmError}</span>
          </div>
        )}

        {linkedNotebook && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#2F6649]">
                Taccuino collegato · <span className="tabular-nums">{linkedNotebook.totalSourcesCount}</span> fonti
              </p>
              <p className="mt-0.5 truncate font-serif text-base font-bold text-[#292524]">
                {linkedNotebook.displayName}
              </p>
            </div>
            <a
              href={linkedNotebook.notebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2F6649]/40 bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#2F6649] hover:bg-[#EDF5F0]"
            >
              <span>Apri su NotebookLM</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}

        {!userEmail || !hasGoogleToken ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void onConnectNotebookLm()}
              disabled={isSyncingNotebookLm}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2F6649] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039] disabled:opacity-60 sm:w-auto sm:text-[15px]"
            >
              {isSyncingNotebookLm ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Collegamento in corso...</span>
                </>
              ) : (
                <>
                  <BookMarked className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {userEmail
                      ? 'Attiva permessi Google NotebookLM'
                      : 'Collega Google NotebookLM'}
                  </span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {notebookList.length > 0 && (
              <div className="rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="notebooklm-select"
                    className="text-sm font-semibold text-[#292524]"
                  >
                    Taccuino di destinazione su NotebookLM
                  </label>
                  <button
                    type="button"
                    onClick={onRefreshNotebooks}
                    disabled={isSyncingNotebookLm}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#2B4C7E] hover:bg-[#FCFBF7]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Aggiorna elenco</span>
                  </button>
                </div>
                <select
                  id="notebooklm-select"
                  value={selectedNotebookName || linkedNotebook?.notebookName || ''}
                  onChange={(e) => setSelectedNotebookName(e.target.value)}
                  className="mt-2 min-h-[42px] w-full rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-2 text-sm font-medium text-[#292524]"
                >
                  <option value="">
                    Crea o trova automaticamente «{getDisplayBookTitle(reg.bookWorkingTitle)}»
                  </option>
                  {notebookList.map((nb) => (
                    <option key={nb.name} value={nb.name}>
                      {nb.displayName || nb.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {confirmNotebookSyncOpen ? (
              <div className="rounded-xl border border-[#2F6649]/35 bg-[#EDF5F0] p-4">
                <p className="text-sm font-semibold text-[#292524] sm:text-[15px]">
                  Conferma invio a Google NotebookLM
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
                  Stai per inviare la scheda editoriale, {projectState.ideas.length}{' '}
                  {projectState.ideas.length === 1 ? 'ricordo' : 'ricordi'} e{' '}
                  {projectState.chapters.length}{' '}
                  {projectState.chapters.length === 1 ? 'capitolo' : 'capitoli'} al tuo taccuino su Google NotebookLM. Vuoi procedere?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmNotebookSyncOpen(false);
                      void onSyncToNotebookLm(
                        selectedNotebookName || linkedNotebook?.notebookName || undefined
                      );
                    }}
                    disabled={isSyncingNotebookLm}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039]"
                  >
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>Sì, invia su NotebookLM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmNotebookSyncOpen(false)}
                    className="min-h-[42px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#292524]"
                  >
                    Annulla
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmNotebookSyncOpen(true)}
                disabled={isSyncingNotebookLm}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2F6649] px-5 py-2.5 text-sm font-semibold text-[#FCFBF7] hover:bg-[#245039] disabled:opacity-60 sm:w-auto sm:text-[15px]"
              >
                {isSyncingNotebookLm ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Invio in corso su NotebookLM...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>Invia ricordi e capitoli su NotebookLM</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2d. Pubblica su Amazon KDP (Pacchetto guidato pronto da copiare) */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <BookOpenCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#8C3B24]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
              Pubblica su Amazon KDP (Pacchetto pronto)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#57534E] sm:text-[15px]">
              Amazon KDP non consente l’invio automatico esterno: per sicurezza vanno caricati i file direttamente sul tuo account Amazon. Qui hai già tutti i testi da copiare con un tocco insieme ai file salvati su Google Drive.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
          <div className="flex flex-col gap-2 border-b border-[#E2DACB] pb-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Titolo del libro per Amazon
              </p>
              <p className="mt-0.5 font-serif text-base font-bold text-[#292524]">
                {kdpMeta.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyKdpField('title', kdpMeta.title)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#EFEAE0]"
            >
              {copiedKdpField === 'title' ? (
                <>
                  <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                  <span>Copiato</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copia titolo</span>
                </>
              )}
            </button>
          </div>

          {kdpMeta.subtitle && (
            <div className="flex flex-col gap-2 border-b border-[#E2DACB] pb-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                  Sottotitolo
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#292524] sm:text-[15px]">
                  {kdpMeta.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyKdpField('subtitle', kdpMeta.subtitle)}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#EFEAE0]"
              >
                {copiedKdpField === 'subtitle' ? (
                  <>
                    <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                    <span>Copiato</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copia sottotitolo</span>
                  </>
                )}
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2 border-b border-[#E2DACB] pb-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Autore e Formato Stampa KDP
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#292524] sm:text-[15px]">
                {kdpMeta.authorName}
              </p>
              <p className="mt-0.5 text-xs text-[#57534E] sm:text-sm">
                {kdpMeta.trimSizeLabel} · Lingua: {kdpMeta.languageLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyKdpField('author', kdpMeta.authorName)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#EFEAE0]"
            >
              {copiedKdpField === 'author' ? (
                <>
                  <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                  <span>Copiato</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copia autore</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Descrizione del libro per Amazon KDP
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#57534E]">
                {kdpMeta.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyKdpField('description', kdpMeta.description)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-sm font-semibold text-[#292524] hover:bg-[#EFEAE0]"
            >
              {copiedKdpField === 'description' ? (
                <>
                  <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
                  <span>Copiato</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copia descrizione</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-sm text-[#57534E]">
            1) Salva prima su <strong className="text-[#292524]">Google Drive</strong> qui sopra · 2) Apri Amazon KDP · 3) Carica il PDF e la Copertina PNG dalla tua cartella Drive.
          </p>
          <a
            href="https://kdp.amazon.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#8C3B24] px-4 py-2 text-sm font-semibold text-[#FCFBF7] hover:bg-[#702E1C]"
          >
            <span>Apri Amazon KDP per pubblicare</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 3. Controllo stile e Archivio fonti */}
      <section className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#292524] sm:text-xl">
              Controllo dello stile e ricordi salvati ({projectState.ideas.length})
            </h2>
            <p className="mt-1 text-sm text-[#57534E] sm:text-[15px]">
              Verifica se tutti i capitoli e i ricordi mantengono lo stesso tono naturale scelto da te.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onCheckTone()}
            disabled={isCheckingTone || totalTextsCount === 0}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-3.5 py-2 text-sm font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8] disabled:opacity-50"
          >
            {isCheckingTone ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Controllo in corso...</span>
              </>
            ) : (
              <>
                <BookCheck className="h-4 w-4" aria-hidden="true" />
                <span>Controlla coerenza dello stile</span>
              </>
            )}
          </button>
        </div>

        {toneCheckError && (
          <p className="mt-3 rounded-xl border border-[#8C3B24]/25 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]">
            {toneCheckError}
          </p>
        )}

        {toneCheckResult && !isCheckingTone && (
          <div className="mt-4 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4 text-sm sm:text-[15px]">
            <div className="flex items-center gap-2 font-semibold text-[#292524]">
              {toneCheckResult.coherence === 'coerente' ? (
                <CheckCircle2 className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4 text-[#2B4C7E]" aria-hidden="true" />
              )}
              <span>{toneCheckResult.verdictLabel}</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-[#57534E]">
              {toneCheckResult.shortAnalysis}
            </p>
          </div>
        )}

        {projectState.ideas.length > 0 && (
          <ul className="mt-4 space-y-2.5">
            {projectState.ideas
              .slice()
              .reverse()
              .map((idea) => {
                const catLabel = IDEA_CATEGORY_LABELS[idea.category];
                const factLabel = FACT_TYPE_LABELS[idea.factType];
                const isConfirmingDelete = confirmDeleteIdeaId === idea.id;
                return (
                  <li
                    key={idea.id}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#2B4C7E]">
                        {catLabel === factLabel ? catLabel : `${catLabel} · ${factLabel}`}
                      </p>
                      <p className="mt-0.5 font-serif text-base font-bold text-[#292524]">
                        {idea.title}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#57534E]">
                        {idea.content}
                      </p>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteIdea(idea.id);
                            setConfirmDeleteIdeaId(null);
                          }}
                          className="min-h-[40px] rounded-xl bg-[#8C3B24] px-3 py-1.5 text-xs font-semibold text-[#FCFBF7]"
                        >
                          Sì, elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdeaId(null)}
                          className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3 py-1.5 text-xs font-semibold text-[#292524]"
                        >
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdeaId(idea.id)}
                        aria-label={`Elimina ricordo ${idea.title}`}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E2DACB] bg-[#FCFBF7] px-3 py-1.5 text-sm font-medium text-[#57534E] hover:border-[#8C3B24] hover:text-[#8C3B24]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Elimina</span>
                      </button>
                    )}
                  </li>
                );
              })}
          </ul>
        )}

        {/* Sezione facoltativa per collaboratori / esportazione fonti NotebookLM / ricomincia */}
        <div className="mt-5 border-t border-[#E2DACB] pt-4">
          <button
            type="button"
            onClick={() => setShowAdvancedSources((prev) => !prev)}
            className="min-h-[40px] text-sm font-semibold text-[#57534E] underline underline-offset-4 hover:text-[#292524]"
          >
            {showAdvancedSources
              ? 'Nascondi opzioni per collaboratori'
              : 'Opzioni facoltative per chi ti aiuta (esportazione fonti / ricomincia)'}
          </button>

          {showAdvancedSources && (
            <div className="mt-3 space-y-3.5 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-4">
              <p className="text-sm leading-relaxed text-[#57534E]">
                Tutto il lavoro automatico (scrittura capitoli, copertina, riepilogo audio) gira già qui dentro. Se un collaboratore vuole aprire le fonti anche su NotebookLM esterno, può scaricare questo file unico manuale:
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadText(
                      buildNotebookLMSourcesText(projectState),
                      `fonti-${getBookFileSlug(reg.bookWorkingTitle)}-notebooklm.md`
                    )
                  }
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-sm font-semibold text-[#292524]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Scarica fonti ordinate (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('sources')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-2 text-sm font-semibold text-[#292524]"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {copiedMode === 'sources' ? 'Fonti copiate!' : 'Copia fonti'}
                  </span>
                </button>
              </div>

              <div className="border-t border-[#E2DACB] pt-3">
                <button
                  type="button"
                  onClick={onRequestReset}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#8C3B24] hover:bg-[#FCFBF7]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Ricomincia un progetto da capo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
