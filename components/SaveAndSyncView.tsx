'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  BookMarked,
  BookOpenCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  getBookFileSlug,
  getBookReadinessSummary,
  getDisplayBookTitle,
  type ProjectState,
  type ToneCheckResult,
} from '@/lib/editorial';
import { type LinkedGoogleDriveInfo } from '@/lib/googleDrive';
import { type NotebookLmNotebookSummary } from '@/lib/notebooklmMcp';
import {
  buildBookDocxBlob,
  buildBookEpubBlob,
  buildGoogleCalendarReminderUrl,
  buildMarkdownVaultZipBlob,
  buildWritingReminderIcs,
} from '@/lib/bookExportFormats';
import { printHtmlDocumentSafely } from '@/lib/printBook';
import {
  buildComicPrintPackageBlob,
  getComicPackageFileName,
} from '@/lib/comicExport';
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
  coverDataUrl?: string | null;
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
  coverDataUrl = null,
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
  const [showHelperTools, setShowHelperTools] = useState(false);
  const [showMcpConfig, setShowMcpConfig] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'all' | 'sources' | 'mcp' | 'mcp-config' | null>(null);
  const [copiedKdpField, setCopiedKdpField] = useState<string | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [printMessage, setPrintMessage] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<
    'docx' | 'epub' | 'zip' | 'comic' | null
  >(null);
  const [reminderDays, setReminderDays] = useState<('TU' | 'FR' | 'MO' | 'WE' | 'TH' | 'SA' | 'SU')[]>([
    'TU',
    'FR',
  ]);
  const [reminderHour, setReminderHour] = useState<number>(10);
  const [collabEmail, setCollabEmail] = useState('');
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
        'Questo browser blocca la copia automatica negli appunti: seleziona il testo o usa i pulsanti di scaricamento.'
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

  const handleDownloadRichFormat = async (format: 'docx' | 'epub' | 'zip') => {
    setDownloadingFormat(format);
    setPrintMessage(null);
    try {
      const slug = getBookFileSlug(reg.bookWorkingTitle);
      const blob =
        format === 'epub'
          ? await buildBookEpubBlob(projectState, coverDataUrl)
          : format === 'zip'
            ? await buildMarkdownVaultZipBlob(projectState, coverDataUrl)
            : await buildBookDocxBlob(projectState);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = format === 'zip' ? `${slug}-markdown-vault.zip` : `${slug}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setPrintMessage(
        `Non sono riuscito a creare il file .${format}. Puoi usare «Stampa o Salva PDF» qui sopra.`
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleDownloadComicPackage = async () => {
    setDownloadingFormat('comic');
    setPrintMessage(null);
    try {
      const blob = await buildComicPrintPackageBlob({ state: projectState });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = getComicPackageFileName(
        reg.bookWorkingTitle,
        reg.comicSpec.volumeNumber
      );
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setPrintMessage(
        'Pacchetto KDP pronto: manifest, immagini e LEGGIMI.txt. Aprilo con il costruttore Rust per il PDF.'
      );
    } catch {
      setPrintMessage('Non sono riuscito a preparare il pacchetto di stampa del fumetto.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const mcpEndpoint =
    typeof window !== 'undefined' ? `${window.location.origin}/api/mcp` : '/api/mcp';

  const mcpClientConfigJson = JSON.stringify(
    {
      mcpServers: {
        'il-mio-libro': {
          url: mcpEndpoint,
          transport: 'http',
        },
      },
    },
    null,
    2
  );

  const handleCopyMcpEndpoint = async () => {
    setClipboardError(null);
    try {
      await navigator.clipboard.writeText(mcpEndpoint);
      setCopiedMode('mcp');
      window.setTimeout(() => setCopiedMode(null), 2600);
    } catch {
      setClipboardError('Indirizzo MCP: ' + mcpEndpoint);
    }
  };

  const handleCopyMcpConfig = async () => {
    setClipboardError(null);
    try {
      await navigator.clipboard.writeText(mcpClientConfigJson);
      setCopiedMode('mcp-config');
      window.setTimeout(() => setCopiedMode(null), 2600);
    } catch {
      setClipboardError('Copia manuale richiesta per la configurazione MCP.');
    }
  };

  const bookDisplayTitle = getDisplayBookTitle(reg.bookWorkingTitle);
  const calendarUrl = buildGoogleCalendarReminderUrl({
    bookTitle: bookDisplayTitle,
    hour: reminderHour,
    days: reminderDays,
  });

  const toggleReminderDay = (day: 'TU' | 'FR' | 'MO' | 'WE' | 'TH' | 'SA' | 'SU') => {
    setReminderDays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day];
    });
  };

  const handleAddCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = collabEmail.trim().toLowerCase();
    if (!clean) return;
    await onAddCollaborator(clean);
    setCollabEmail('');
  };

  return (
    <div className="space-y-5">
      {/* 1. Scheda principale: Stampa o Salva subito */}
      <section className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 sm:p-7">
        <h1 className="font-serif text-3xl font-normal tracking-[-0.025em] text-[#141413] sm:text-[36px]">
          Stampa o Salva il tuo Libro
        </h1>
        <p className="mt-1.5 text-base leading-relaxed text-[#4E4B45]">
          Tutto quello che racconti resta già salvato automaticamente. Da qui puoi stampare il libro su carta, salvarlo in PDF oppure scaricare una copia di testo.
        </p>

        {/* Riepilogo numeri reali del libro */}
        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4 sm:grid-cols-4">
          <div>
            <dt className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#4E4B45]">
              Capitoli
            </dt>
            <dd className="mt-1 font-mono text-2xl font-medium text-[#141413] tabular-nums">
              {readiness.totalChapters}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#4E4B45]">
              Confermati
            </dt>
            <dd className="mt-1 font-mono text-2xl font-medium text-[#1F5130] tabular-nums">
              {readiness.approvedChapters}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#4E4B45]">
              Parole scritte
            </dt>
            <dd className="mt-1 font-mono text-2xl font-medium text-[#141413] tabular-nums">
              {readiness.totalWords.toLocaleString('it-IT')}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#4E4B45]">
              Pagine stimate
            </dt>
            <dd className="mt-1 font-mono text-2xl font-medium text-[#6E3418] tabular-nums">
              {readiness.estimatedPrintPages}
            </dd>
          </div>
        </dl>

        {readiness.chaptersWithMissingDetails > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E8A55A]/45 bg-[#FFF9F2] p-3.5 text-sm font-medium text-[#6E3418]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Hai ancora {readiness.chaptersWithMissingDetails}{' '}
              {readiness.chaptersWithMissingDetails === 1 ? 'capitolo' : 'capitoli'} con qualche dettaglio da confermare. Puoi comunque stampare adesso o controllare in{' '}
              <strong className="text-[#141413]">Il Mio Libro</strong>.
            </span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDirectPrintPdf}
            className="flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#7E3A1B] px-5 py-3 text-base font-semibold text-[#FFFFFF] transition-colors hover:bg-[#8A431F]"
          >
            <Printer className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Stampa o Salva PDF del libro</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadRichFormat('docx')}
            disabled={downloadingFormat !== null}
            className="flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#181715] px-5 py-3 text-base font-medium text-[#FAF9F5] transition-colors hover:bg-[#252320] disabled:opacity-60"
          >
            {downloadingFormat === 'docx' ? (
              <>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#7E3A1B]" aria-hidden="true" />
                <span>Preparo Word (.docx)...</span>
              </>
            ) : (
              <>
                <FileText className="h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                <span>Scarica file Word (.docx)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadRichFormat('epub')}
            disabled={downloadingFormat !== null}
            className="flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-5 py-3 text-base font-medium text-[#141413] transition-colors hover:bg-[#EFE9DE] disabled:opacity-60"
          >
            {downloadingFormat === 'epub' ? (
              <>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#6E3418]" aria-hidden="true" />
                <span>Preparo eBook (.epub)...</span>
              </>
            ) : (
              <>
                <BookOpenCheck className="h-5 w-5 shrink-0 text-[#6E3418]" aria-hidden="true" />
                <span>Scarica eBook con copertina (.epub)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              handleDownloadText(
                buildProjectExportText(projectState, 'txt'),
                `${getBookFileSlug(reg.bookWorkingTitle)}.txt`
              )
            }
            className="flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-5 py-3 text-base font-medium text-[#141413] transition-colors hover:bg-[#EFE9DE]"
          >
            <Download className="h-5 w-5 shrink-0 text-[#4E4B45]" aria-hidden="true" />
            <span>Scarica testo semplice (.txt)</span>
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#4E4B45]">
          Quando premi <strong className="text-[#141413]">Stampa o Salva PDF</strong> si apre la finestra di stampa: puoi stampare su carta oppure scegliere <strong className="text-[#141413]">«Salva come PDF»</strong> per conservarlo o mandarlo in tipografia.
        </p>

        {printMessage && (
          <p className="mt-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-3 text-sm font-medium text-[#141413]">
            {printMessage}
          </p>
        )}
      </section>

      {/* 2. Account e App sul Telefono */}
      <section className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413] sm:text-2xl">
              Il tuo libro al sicuro sul tuo account
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#4E4B45] sm:text-[15px]">
              Se entri con lo stesso account sul telefono e sul computer di casa, ritrovi sempre gli stessi appunti e capitoli.
            </p>
          </div>
        </div>

        {syncFeedback && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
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
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] transition-colors hover:bg-[#252320] disabled:opacity-60 sm:w-auto sm:text-[15px]"
            >
              {isSyncingAuth ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Accesso in corso...</span>
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Accedi con Google</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#1F5130]">
                Salvato al sicuro sul tuo account
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-[#141413] sm:text-base">
                {userEmail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Esci</span>
            </button>
          </div>
        )}

        <div className="mt-4">
          <PWAInstallButton variant="card" />
        </div>
      </section>

      {/* 2b. Promemoria gentile su Google Calendar / iOS / Outlook */}
      <section className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          <div className="flex-1">
            <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413] sm:text-2xl">
              Promemoria gentile per raccontare 10 minuti
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#4E4B45] sm:text-[15px]">
              Scegli i giorni preferiti e aggiungi un piccolo appuntamento su Google Calendar (oppure scarica il promemoria per telefono iPhone/Android): bastano 10 minuti di ricordi a voce.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              { code: 'MO', label: 'Lun' },
              { code: 'TU', label: 'Mar' },
              { code: 'WE', label: 'Mer' },
              { code: 'TH', label: 'Gio' },
              { code: 'FR', label: 'Ven' },
              { code: 'SA', label: 'Sab' },
              { code: 'SU', label: 'Dom' },
            ] as const
          ).map((d) => {
            const active = reminderDays.includes(d.code);
            return (
              <button
                key={d.code}
                type="button"
                onClick={() => toggleReminderDay(d.code)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                    : 'border-[#767066] bg-[#FAF9F5] text-[#141413] hover:border-[#7E3A1B]'
                }`}
              >
                {d.label}
              </button>
            );
          })}

          <label htmlFor="reminder-hour-select" className="sr-only">
            Orario del promemoria
          </label>
          <select
            id="reminder-hour-select"
            value={reminderHour}
            onChange={(e) => setReminderHour(Number(e.target.value))}
            className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FAF9F5] px-3 py-1.5 text-sm font-medium text-[#141413]"
          >
            {[9, 10, 11, 15, 16, 17, 18, 20].map((h) => (
              <option key={h} value={h}>
                Ore {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#8A431F]"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Aggiungi a Google Calendar</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() =>
              handleDownloadText(
                buildWritingReminderIcs({
                  bookTitle: bookDisplayTitle,
                  hour: reminderHour,
                  days: reminderDays,
                }),
                `promemoria-${getBookFileSlug(reg.bookWorkingTitle)}.ics`,
                'text/calendar;charset=utf-8'
              )
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
          >
            <Download className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
            <span>Scarica promemoria (.ics)</span>
          </button>
        </div>
      </section>

      {/* 3. Cassetto chiuso di default: Opzioni avanzate (per un familiare o aiutante) */}
      <section className="rounded-2xl border border-[#767066] bg-[#FAF9F5] p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setShowHelperTools((prev) => !prev)}
          aria-expanded={showHelperTools}
          className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#EFE9DE]/60"
        >
          <div>
            <p className="font-serif text-xl font-normal text-[#141413]">
              Opzioni avanzate (per un familiare o aiutante)
            </p>
            <p className="text-sm text-[#4E4B45]">
              Google Drive, NotebookLM, controllo stile, collaboratori e stampa editoriale.
            </p>
          </div>
          {showHelperTools ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-[#4E4B45]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-[#4E4B45]" aria-hidden="true" />
          )}
        </button>

        {showHelperTools && (
          <div className="mt-5 space-y-5 border-t border-[#767066] pt-5">
            {/* Esportazioni extra e copia completa */}
            <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5">
              <h3 className="font-serif text-xl font-normal text-[#141413]">
                Altri formati di salvataggio
              </h3>
              <p className="mt-1 text-sm text-[#4E4B45]">
                Scarica il libro impaginato in HTML, il testo formattato per editori oppure copia tutto in un clic.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadText(
                      buildPrintableBookHtml(projectState),
                      `${getBookFileSlug(reg.bookWorkingTitle)}-pronto-stampa.html`,
                      'text/html;charset=utf-8'
                    )
                  }
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#F5F0E8] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#6E3418]" aria-hidden="true" />
                  <span>Scarica impaginato (.html)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleDownloadText(
                      buildProjectExportText(projectState, 'md'),
                      `${getBookFileSlug(reg.bookWorkingTitle)}.md`
                    )
                  }
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Scarica testo ordinato (.md)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopy('all')}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                >
                  {copiedMode === 'all' ? (
                    <>
                      <Check className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                      <span>Tutto copiato!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copia tutto negli appunti</span>
                    </>
                  )}
                </button>

                {onOpenFileImport && (
                  <button
                    type="button"
                    onClick={onOpenFileImport}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#F5F0E8] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                  >
                    <FileUp className="h-4 w-4 shrink-0 text-[#6E3418]" aria-hidden="true" />
                    <span>Aggiungi foto di pagine o file</span>
                  </button>
                )}

                {reg.workType === 'fumetto' && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadComicPackage()}
                    disabled={downloadingFormat !== null}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-medium text-white hover:bg-[#22385E] disabled:opacity-60 sm:col-span-2"
                  >
                    {downloadingFormat === 'comic' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Preparo il pacchetto KDP del fumetto...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Scarica Pacchetto KDP Fumetto (.zip)</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDownloadRichFormat('zip')}
                  disabled={downloadingFormat !== null}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#F5F0E8] px-4 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-60 sm:col-span-2"
                >
                  {downloadingFormat === 'zip' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[#1F5130]" aria-hidden="true" />
                      <span>Preparo Backup Markdown Vault (.zip)...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 shrink-0 text-[#1F5130]" aria-hidden="true" />
                      <span>Scarica Backup Completo Markdown Vault (.zip)</span>
                    </>
                  )}
                </button>
              </div>

              {clipboardError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
                >
                  {clipboardError}
                </p>
              )}
            </div>

            {/* Collaboratori di famiglia */}
            {userEmail && isOwner && (
              <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5">
                <h3 className="font-serif text-xl font-normal text-[#141413]">
                  Familiari o aiutanti autorizzati
                </h3>
                <p className="mt-1 text-sm text-[#4E4B45]">
                  Puoi aggiungere fino a 5 email Google di persone fidate che ti aiutano dal loro computer.
                </p>

                <form
                  onSubmit={(e) => void handleAddCollab(e)}
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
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
                    className="min-h-[44px] flex-1 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#141413]"
                  />
                  <button
                    type="submit"
                    disabled={!collabEmail.trim() || reg.collaboratorEmails.length >= 5}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#181715] px-4 py-2 text-sm font-medium text-[#FAF9F5] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                    <span>Aggiungi</span>
                  </button>
                </form>

                {reg.collaboratorEmails.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {reg.collaboratorEmails.map((email) => (
                      <li
                        key={email}
                        className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#767066] bg-[#F5F0E8] px-3.5 py-1.5 text-sm font-medium text-[#141413]"
                      >
                        <span className="truncate">{email}</span>
                        <button
                          type="button"
                          onClick={() => void onRemoveCollaborator(email)}
                          aria-label={`Rimuovi ${email}`}
                          className="ml-3 min-h-[44px] rounded-lg px-2.5 py-1 text-xs font-medium text-[#8F2D2D] hover:bg-[#FDF2F2]"
                        >
                          Rimuovi
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Google Drive e Google Docs */}
            <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5">
              <div className="flex items-start gap-2.5">
                <HardDrive className="mt-1 h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                <div className="flex-1">
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Salva su Google Drive e Google Docs
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                    Crea una cartella su Google Drive («{getDisplayBookTitle(reg.bookWorkingTitle)}») con il documento modificabile su Google Docs, il PDF per la stampa e la copertina PNG.
                  </p>
                </div>
              </div>

              {driveFeedback && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{driveFeedback}</span>
                </div>
              )}

              {driveError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{driveError}</span>
                </div>
              )}

              {linkedDriveFolder && (
                <div className="mt-4 space-y-2.5 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#1F5130]">
                        Cartella su Google Drive pronta
                      </p>
                      <p className="mt-0.5 truncate font-serif text-lg font-medium text-[#141413]">
                        {linkedDriveFolder.folderName}
                      </p>
                    </div>
                    <a
                      href={linkedDriveFolder.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                    >
                      <FolderOpen className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                      <span>Apri cartella</span>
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
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                        >
                          <FileText className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                          <span>Apri Google Doc</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                      {linkedDriveFolder.pdfFile && (
                        <a
                          href={linkedDriveFolder.pdfFile.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#1F5130] hover:bg-[#F2F8F4]"
                        >
                          <Printer className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                          <span>Apri PDF pronto</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                      {linkedDriveFolder.coverFile && (
                        <a
                          href={linkedDriveFolder.coverFile.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                        >
                          <ImageIcon className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                          <span>Apri Copertina</span>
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
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-60 sm:w-auto"
                  >
                    {isSyncingDrive ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Collegamento a Google Drive...</span>
                      </>
                    ) : (
                      <>
                        <HardDrive className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                        <span>
                          {userEmail ? 'Attiva Google Drive' : 'Collega Google Drive'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-4">
                  {confirmDriveSyncOpen ? (
                    <div className="rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
                      <p className="text-sm font-semibold text-[#141413]">
                        Conferma salvataggio su Google Drive
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                        Salviamo il documento Google Docs, il PDF impaginato e la copertina ad alta risoluzione nella cartella «{getDisplayBookTitle(reg.bookWorkingTitle)}». Vuoi procedere?
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDriveSyncOpen(false);
                            void onSyncToGoogleDrive();
                          }}
                          disabled={isSyncingDrive}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F]"
                        >
                          <UploadCloud className="h-4 w-4" aria-hidden="true" />
                          <span>Sì, salva su Google Drive</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDriveSyncOpen(false)}
                          className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141413]"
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
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-60 sm:w-auto"
                    >
                      {isSyncingDrive ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Salvataggio in corso...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                          <span>Salva libro e copertina su Google Drive</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Collegamento a Google NotebookLM */}
            <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5">
              <div className="flex items-start gap-2.5">
                <BookMarked className="mt-1 h-5 w-5 shrink-0 text-[#1F5130]" aria-hidden="true" />
                <div className="flex-1">
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Archivio su Google NotebookLM
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                    Invia la scheda, gli appunti e i capitoli (inclusi quelli letti da foto o documenti) al tuo taccuino personale Google NotebookLM.
                  </p>
                </div>
              </div>

              {notebookLmFeedback && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{notebookLmFeedback}</span>
                </div>
              )}

              {notebookLmError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{notebookLmError}</span>
                </div>
              )}

              {linkedNotebook && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-wide text-[#1F5130]">
                      Taccuino collegato ·{' '}
                      <span className="tabular-nums">{linkedNotebook.totalSourcesCount}</span> fonti
                    </p>
                    <p className="mt-0.5 truncate font-serif text-lg font-medium text-[#141413]">
                      {linkedNotebook.displayName}
                    </p>
                  </div>
                  <a
                    href={linkedNotebook.notebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                  >
                    <span>Apri su NotebookLM</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#6E3418]" aria-hidden="true" />
                  </a>
                </div>
              )}

              {!userEmail || !hasGoogleToken ? (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void onConnectNotebookLm()}
                    disabled={isSyncingNotebookLm}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-60 sm:w-auto"
                  >
                    {isSyncingNotebookLm ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Collegamento in corso...</span>
                      </>
                    ) : (
                      <>
                        <BookMarked className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                        <span>
                          {userEmail ? 'Attiva Google NotebookLM' : 'Collega Google NotebookLM'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {notebookList.length > 0 && (
                    <div className="rounded-xl border border-[#767066] bg-[#F5F0E8] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="notebooklm-select"
                          className="text-sm font-medium text-[#141413]"
                        >
                          Taccuino di destinazione su NotebookLM
                        </label>
                        <button
                          type="button"
                          onClick={onRefreshNotebooks}
                          disabled={isSyncingNotebookLm}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#6E3418] hover:bg-[#FFFFFF]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Aggiorna elenco</span>
                        </button>
                      </div>
                      <select
                        id="notebooklm-select"
                        value={selectedNotebookName || linkedNotebook?.notebookName || ''}
                        onChange={(e) => setSelectedNotebookName(e.target.value)}
                        className="mt-2 min-h-[44px] w-full rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#141413]"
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
                    <div className="rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
                      <p className="text-sm font-semibold text-[#141413]">
                        Conferma invio a Google NotebookLM
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                        Inviamo la scheda, {projectState.ideas.length}{' '}
                        {projectState.ideas.length === 1 ? 'appunto' : 'appunti'} e{' '}
                        {projectState.chapters.length}{' '}
                        {projectState.chapters.length === 1 ? 'capitolo' : 'capitoli'} al tuo taccuino. Vuoi procedere?
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmNotebookSyncOpen(false);
                            void onSyncToNotebookLm(selectedNotebookName || undefined);
                          }}
                          disabled={isSyncingNotebookLm}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F]"
                        >
                          <UploadCloud className="h-4 w-4" aria-hidden="true" />
                          <span>Sì, invia su NotebookLM</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmNotebookSyncOpen(false)}
                          className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141413]"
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
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#181715] px-5 py-2.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-60 sm:w-auto"
                    >
                      {isSyncingNotebookLm ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Invio in corso...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                          <span>Invia appunti e capitoli su NotebookLM</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#767066] pt-3">
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadText(
                      buildNotebookLMSourcesText(projectState),
                      `fonti-${getBookFileSlug(reg.bookWorkingTitle)}-notebooklm.md`
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Scarica fonti (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('sources')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413]"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {copiedMode === 'sources' ? 'Fonti copiate!' : 'Copia fonti'}
                  </span>
                </button>
              </div>
            </div>

            {/* Pubblicazione editoriale su Amazon KDP */}
            <div className="rounded-2xl bg-[#181715] p-5 text-[#FAF9F5]">
              <div className="flex items-start gap-2.5">
                <BookOpenCheck className="mt-1 h-5 w-5 shrink-0 text-[#E8A37C]" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#E8A37C]">
                    Stampa editoriale · Formato Libro
                  </p>
                  <h3 className="mt-1 font-serif text-2xl font-normal text-[#FAF9F5]">
                    Dati pronti per pubblicare su Amazon
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#C9C5BC]">
                    Se un familiare ti aiuta a mettere il libro in libreria su Amazon KDP, qui trova titolo, autore e descrizione pronti da copiare in un tocco.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3 rounded-xl border border-[#33302B] bg-[#252320] p-4">
                <div className="flex flex-col gap-2 border-b border-[#33302B] pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#C9C5BC]">
                      Titolo del libro
                    </p>
                    <p className="mt-0.5 font-serif text-lg font-normal text-[#FAF9F5]">
                      {kdpMeta.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyKdpField('title', kdpMeta.title)}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#3A3732] bg-[#1F1E1B] px-3 py-1.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#302D29]"
                  >
                    {copiedKdpField === 'title' ? (
                      <>
                        <Check className="h-4 w-4 text-[#5DB872]" aria-hidden="true" />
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
                  <div className="flex flex-col gap-2 border-b border-[#33302B] pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#C9C5BC]">
                        Sottotitolo
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[#FAF9F5]">
                        {kdpMeta.subtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyKdpField('subtitle', kdpMeta.subtitle)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#3A3732] bg-[#1F1E1B] px-3 py-1.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#302D29]"
                    >
                      {copiedKdpField === 'subtitle' ? (
                        <>
                          <Check className="h-4 w-4 text-[#5DB872]" aria-hidden="true" />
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

                <div className="flex flex-col gap-2 border-b border-[#33302B] pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#C9C5BC]">
                      Autore e formato
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#FAF9F5]">
                      {kdpMeta.authorName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[#C9C5BC]">
                      {kdpMeta.trimSizeLabel} · Lingua: {kdpMeta.languageLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyKdpField('author', kdpMeta.authorName)}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#3A3732] bg-[#1F1E1B] px-3 py-1.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#302D29]"
                  >
                    {copiedKdpField === 'author' ? (
                      <>
                        <Check className="h-4 w-4 text-[#5DB872]" aria-hidden="true" />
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
                    <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#C9C5BC]">
                      Descrizione per i lettori
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#E2DFD8]">
                      {kdpMeta.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyKdpField('description', kdpMeta.description)}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#3A3732] bg-[#1F1E1B] px-3 py-1.5 text-sm font-medium text-[#FAF9F5] hover:bg-[#302D29]"
                  >
                    {copiedKdpField === 'description' ? (
                      <>
                        <Check className="h-4 w-4 text-[#5DB872]" aria-hidden="true" />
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

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#C9C5BC]">
                  1) Salva su Google Drive · 2) Apri Amazon KDP · 3) Carica PDF e Copertina.
                </p>
                <a
                  href="https://kdp.amazon.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F]"
                >
                  <span>Apri Amazon KDP</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Controllo coerenza dello stile ed elenco appunti */}
            <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Controllo dello stile e archivio appunti (
                    <span className="font-mono text-lg tabular-nums">
                      {projectState.ideas.length}
                    </span>
                    )
                  </h3>
                  <p className="mt-1 text-sm text-[#4E4B45]">
                    Verifica se tutti i capitoli e gli appunti mantengono la tua voce naturale.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onCheckTone()}
                  disabled={isCheckingTone || totalTextsCount === 0}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-2 text-sm font-medium text-[#141413] hover:border-[#7E3A1B] disabled:opacity-50"
                >
                  {isCheckingTone ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[#7E3A1B]" aria-hidden="true" />
                      <span>Controllo in corso...</span>
                    </>
                  ) : (
                    <>
                      <BookCheck className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                      <span>Controlla coerenza dello stile</span>
                    </>
                  )}
                </button>
              </div>

              {toneCheckError && (
                <p className="mt-3 rounded-xl border border-[#8F2D2D]/25 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]">
                  {toneCheckError}
                </p>
              )}

              {toneCheckResult && !isCheckingTone && (
                <div className="mt-4 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-[#141413]">
                    {toneCheckResult.coherence === 'coerente' ? (
                      <CheckCircle2 className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                    ) : (
                      <Info className="h-4 w-4 text-[#6E3418]" aria-hidden="true" />
                    )}
                    <span>{toneCheckResult.verdictLabel}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[#4E4B45]">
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
                          className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4 sm:flex-row sm:items-start"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                              {catLabel === factLabel ? catLabel : `${catLabel} · ${factLabel}`}
                            </p>
                            <p className="mt-0.5 font-serif text-lg font-medium text-[#141413]">
                              {idea.title}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-[#4E4B45]">
                              {idea.content}
                            </p>
                          </div>

                          {isConfirmingDelete ? (
                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteIdea(idea.id);
                                  setConfirmDeleteIdeaId(null);
                                }}
                                className="min-h-[44px] rounded-xl bg-[#8F2D2D] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF]"
                              >
                                Sì, elimina
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteIdeaId(null)}
                                className="min-h-[44px] rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413]"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIdeaId(idea.id)}
                              aria-label={`Elimina appunto ${idea.title}`}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#4E4B45] hover:border-[#8F2D2D] hover:text-[#8F2D2D]"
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
            </div>

            {/* Endpoint MCP gratuito per assistenti e strumenti di famiglia */}
            <div className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl font-normal text-[#141413]">
                    Connessione MCP standard per assistenti esterni
                  </h3>
                  <p className="mt-1 text-sm text-[#4E4B45]">
                    Client compatibili MCP (es. Claude Desktop o Gemini CLI) possono collegarsi gratuitamente a{' '}
                    <code className="rounded bg-[#F5F0E8] px-1.5 py-0.5 font-mono text-xs text-[#141413]">
                      /api/mcp
                    </code>{' '}
                    con 6 tool pronti: <span className="font-mono text-xs">get_book_overview</span>,{' '}
                    <span className="font-mono text-xs">list_chapters</span>,{' '}
                    <span className="font-mono text-xs">read_chapter</span>,{' '}
                    <span className="font-mono text-xs">search_memories</span>,{' '}
                    <span className="font-mono text-xs">add_voice_note</span>,{' '}
                    <span className="font-mono text-xs">export_manuscript_markdown</span>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMcpEndpoint()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                  >
                    {copiedMode === 'mcp' ? (
                      <>
                        <Check className="h-4 w-4 text-[#1F5130]" aria-hidden="true" />
                        <span>Indirizzo copiato</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Copia indirizzo MCP</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMcpConfig((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#767066] bg-[#F5F0E8] px-3.5 py-1.5 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE]"
                  >
                    <span>{showMcpConfig ? 'Nascondi JSON' : 'Configurazione client'}</span>
                  </button>
                </div>
              </div>

              {showMcpConfig && (
                <div className="space-y-2 rounded-xl border border-[#767066] bg-[#FAF9F5] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#4E4B45]">
                      Snippet JSON per Claude Desktop / Gemini CLI
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyMcpConfig()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#767066] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE]"
                    >
                      {copiedMode === 'mcp-config' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#1F5130]" aria-hidden="true" />
                          <span>JSON copiato</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copia JSON</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[#767066] bg-white p-3 font-mono text-xs text-[#141413]">
                    {mcpClientConfigJson}
                  </pre>
                </div>
              )}
            </div>

            {/* Ricomincia progetto da capo */}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onRequestReset}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-[#8F2D2D] hover:bg-[#FDF2F2]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Ricomincia un progetto da capo</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
