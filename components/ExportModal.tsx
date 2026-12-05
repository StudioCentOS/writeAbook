'use client';

import React, { useState } from 'react';
import { Check, Copy, Download, Info, Printer, X } from 'lucide-react';
import {
  buildPrintableBookHtml,
  buildProjectExportText,
  type ProjectState,
} from '@/lib/editorial';
import { sanitizeDriveFilenamePart } from '@/lib/googleDrive';
import { printHtmlDocumentSafely } from '@/lib/printBook';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectState: ProjectState;
}

export default function ExportModal({
  isOpen,
  onClose,
  projectState,
}: ExportModalProps) {
  const [format, setFormat] = useState<'txt' | 'md'>('txt');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border-2 border-[#D6CEBE] bg-[#FAF8F4]">
        <div className="flex items-center justify-between gap-4 border-b border-[#E5DEC9] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="export-modal-title"
              className="font-serif text-2xl font-bold text-[#111827]"
            >
              Esporta, Stampa o Salva PDF
            </h2>
            <p className="mt-0.5 text-[15px] text-[#374151]">
              Tutto il tuo libro pronto da salvare, stampare o caricare su Google Drive e Amazon KDP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra di esportazione"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#D6CEBE] bg-white text-[#111827] hover:bg-[#F3EFE6]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9] bg-white px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-1 rounded-xl bg-[#F3EFE6] p-1">
            <button
              type="button"
              onClick={() => setFormat('txt')}
              className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-[15px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                format === 'txt'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#374151] hover:text-[#111827]'
              }`}
            >
              Testo semplice (.txt)
            </button>
            <button
              type="button"
              onClick={() => setFormat('md')}
              className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-[15px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                format === 'md'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#374151] hover:text-[#111827]'
              }`}
            >
              Ordinato (.md)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#14532D] px-4 py-2 text-[15px] font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#0F3F22]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Stampa / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border-2 border-[#D6CEBE] bg-white px-4 py-2 text-[15px] font-bold text-[#111827] whitespace-nowrap shrink-0 hover:bg-[#F3EFE6]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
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
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2 text-[15px] font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#172554]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.txt</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload('md')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border-2 border-[#1E3A8A] bg-white px-4 py-2 text-[15px] font-bold text-[#172554] whitespace-nowrap shrink-0 hover:bg-[#EEF2FF]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.md</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {copyError && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-[#7C2D12]/35 bg-[#FEF2F2] px-4 py-2.5 text-[15px] font-bold text-[#7C2D12]"
            >
              {copyError}
            </p>
          )}
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E5DEC9] bg-white p-5 font-sans text-[15px] leading-relaxed text-[#111827]">
            {content}
          </pre>
        </div>

        <div className="border-t border-[#E5DEC9] bg-[#F3EFE6] px-5 py-3.5 sm:px-6">
          <div className="flex items-start gap-3 text-[15px] leading-relaxed text-[#374151]">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
            <div>
              <p className="font-bold text-[#111827]">
                Come salvare su Google Drive o pubblicare su Amazon KDP
              </p>
              <p className="mt-0.5">
                Premi <strong>Stampa / PDF</strong> per salvare il libro impaginato oppure usa il collegamento diretto a <strong>Google Drive</strong> nella scheda Salva per generare subito Google Doc, PDF e copertina pronti per Amazon KDP. Non condividere mai password o codici.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
