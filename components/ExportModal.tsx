'use client';

import React, { useState } from 'react';
import { Check, Copy, Download, Info, Loader2, Printer, X } from 'lucide-react';
import {
  buildPrintableBookHtml,
  buildProjectExportText,
  type ProjectState,
} from '@/lib/editorial';
import {
  buildBookDocxBlob,
  buildBookEpubBlob,
  buildMarkdownVaultZipBlob,
} from '@/lib/bookExportFormats';
import {
  buildComicPrintPackageBlob,
  getComicPackageFileName,
} from '@/lib/comicExport';
import { sanitizeDriveFilenamePart } from '@/lib/googleDrive';
import { printHtmlDocumentSafely } from '@/lib/printBook';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectState: ProjectState;
  coverDataUrl?: string | null;
}

export default function ExportModal({
  isOpen,
  onClose,
  projectState,
  coverDataUrl = null,
}: ExportModalProps) {
  const [format, setFormat] = useState<'txt' | 'md'>('txt');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [downloadingExt, setDownloadingExt] = useState<
    'docx' | 'epub' | 'zip' | 'comic' | null
  >(null);

  if (!isOpen) return null;

  const content = buildProjectExportText(projectState, format);

  const handleCopy = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
      setCopyError('Il browser ha bloccato la copia automatica. Usa «.txt» o «.md» qui a fianco.');
    }
  };

  const fileSlug =
    sanitizeDriveFilenamePart(projectState.registry.bookWorkingTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 45) || 'il-mio-libro';

  const handleDownload = (ext: 'txt' | 'md') => {
    const fileContent = buildProjectExportText(projectState, ext);
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${fileSlug}-${dateStamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBinary = async (ext: 'docx' | 'epub' | 'zip') => {
    setDownloadingExt(ext);
    setCopyError(null);
    try {
      const blob =
        ext === 'epub'
          ? await buildBookEpubBlob(projectState, coverDataUrl)
          : ext === 'zip'
            ? await buildMarkdownVaultZipBlob(projectState, coverDataUrl)
            : await buildBookDocxBlob(projectState);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download =
        ext === 'zip'
          ? `${fileSlug}-backup-vault-${dateStamp}.zip`
          : `${fileSlug}-${dateStamp}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setCopyError(`Impossibile preparare il file .${ext} in questo momento.`);
    } finally {
      setDownloadingExt(null);
    }
  };

  const handleDownloadComicPackage = async () => {
    setDownloadingExt('comic');
    setCopyError(null);
    try {
      const blob = await buildComicPrintPackageBlob({ state: projectState });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = getComicPackageFileName(
        projectState.registry.bookWorkingTitle,
        projectState.registry.comicSpec.volumeNumber
      );
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setCopyError('Impossibile preparare il pacchetto di stampa del fumetto.');
    } finally {
      setDownloadingExt(null);
    }
  };

  const handlePrintPdf = () => {
    const html = buildPrintableBookHtml(projectState);
    const ok = printHtmlDocumentSafely(html);
    if (!ok) {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pronto-stampa-${fileSlug}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/50 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-[#E6DFD8] bg-[#FAF9F5]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E6DFD8] px-4 py-4 sm:px-6">
          <div>
            <h2
              id="export-modal-title"
              className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413]"
            >
              Esporta, Stampa o Salva PDF
            </h2>
            <p className="mt-0.5 text-sm text-[#6C6A64]">
              Il tuo libro pronto da stampare su carta, salvare in PDF, Word (.docx) o eBook (.epub).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra di esportazione"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] text-[#141413] hover:bg-[#EFE9DE]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E6DFD8] bg-[#FFFFFF] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1 rounded-xl bg-[#EFE9DE] p-1">
            <button
              type="button"
              onClick={() => setFormat('txt')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                format === 'txt'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#6C6A64] hover:text-[#141413]'
              }`}
            >
              Testo semplice (.txt)
            </button>
            <button
              type="button"
              onClick={() => setFormat('md')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                format === 'md'
                  ? 'bg-[#181715] text-[#FAF9F5]'
                  : 'text-[#6C6A64] hover:text-[#141413]'
              }`}
            >
              Ordinato (.md)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#CC785C] px-3.5 py-1.5 text-sm font-semibold text-[#FFFFFF] whitespace-nowrap shrink-0 hover:bg-[#B8674C]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Stampa / PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadBinary('docx')}
              disabled={downloadingExt !== null}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#181715] px-3.5 py-1.5 text-sm font-medium text-[#FAF9F5] whitespace-nowrap shrink-0 hover:bg-[#252320] disabled:opacity-50"
            >
              {downloadingExt === 'docx' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#CC785C]" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 text-[#CC785C]" aria-hidden="true" />
              )}
              <span>.docx</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadBinary('epub')}
              disabled={downloadingExt !== null}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6DFD8] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE] disabled:opacity-50"
            >
              {downloadingExt === 'epub' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#A9583E]" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 text-[#A9583E]" aria-hidden="true" />
              )}
              <span>.epub</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6DFD8] bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#2E6B46]" aria-hidden="true" />
                  <span>Copiato!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copia tutto</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleDownload('txt')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.txt</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload('md')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.md</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadBinary('zip')}
              disabled={downloadingExt !== null}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] px-3.5 py-1.5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 hover:bg-[#EFE9DE] disabled:opacity-50"
            >
              {downloadingExt === 'zip' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#2E6B46]" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4 text-[#2E6B46]" aria-hidden="true" />
              )}
              <span>Backup Vault (.zip)</span>
            </button>

            {projectState.registry.workType === 'fumetto' && (
              <button
                type="button"
                onClick={() => void handleDownloadComicPackage()}
                disabled={downloadingExt !== null}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2B4C7E] px-3.5 py-1.5 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#22385E] disabled:opacity-50"
              >
                {downloadingExt === 'comic' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Pacchetto KDP fumetto</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {copyError && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-[#C64545]/30 bg-[#FDF2F2] px-3.5 py-2 text-sm font-medium text-[#A63535]"
            >
              {copyError}
            </p>
          )}
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E6DFD8] bg-[#FFFFFF] p-4 font-mono text-xs leading-relaxed text-[#252523] sm:text-sm">
            {content}
          </pre>
        </div>

        <div className="border-t border-[#E6DFD8] bg-[#EFE9DE] px-4 py-3.5 sm:px-6">
          <div className="flex items-start gap-2.5 text-sm leading-relaxed text-[#6C6A64]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A9583E]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#141413]">
                Come salvare su Google Drive o pubblicare su Amazon KDP
              </p>
              <p className="mt-0.5">
                Premi <strong className="text-[#141413]">Stampa / PDF</strong> per salvare il libro impaginato oppure usa il collegamento diretto a <strong className="text-[#141413]">Google Drive</strong> nella scheda Salva per generare subito Google Doc, PDF e copertina pronti per Amazon KDP.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
