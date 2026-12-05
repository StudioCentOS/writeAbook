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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-[#E2DACB] bg-[#F6F2EA]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2DACB] px-4 py-3.5 sm:px-5">
          <div>
            <h2
              id="export-modal-title"
              className="font-serif text-xl font-bold text-[#292524]"
            >
              Esporta, Stampa o Salva PDF
            </h2>
            <p className="mt-0.5 text-sm text-[#57534E]">
              Tutto il tuo libro pronto da salvare, stampare o caricare su Google Drive e Amazon KDP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra di esportazione"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] text-[#292524] hover:bg-[#EFEAE0]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E2DACB] bg-[#FCFBF7] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1 rounded-xl bg-[#EFEAE0] p-1">
            <button
              type="button"
              onClick={() => setFormat('txt')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                format === 'txt'
                  ? 'bg-[#FCFBF7] text-[#292524]'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              Testo semplice (.txt)
            </button>
            <button
              type="button"
              onClick={() => setFormat('md')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                format === 'md'
                  ? 'bg-[#FCFBF7] text-[#292524]'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              Ordinato (.md)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2F6649] px-3.5 py-1.5 text-sm font-semibold text-[#FCFBF7] whitespace-nowrap shrink-0 hover:bg-[#245039]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Stampa / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#292524] whitespace-nowrap shrink-0 hover:bg-[#F6F2EA]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#2F6649]" aria-hidden="true" />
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
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2B4C7E] px-3.5 py-1.5 text-sm font-semibold text-[#FCFBF7] whitespace-nowrap shrink-0 hover:bg-[#1E3A63]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.txt</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownload('md')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2B4C7E]/40 bg-[#FCFBF7] px-3.5 py-1.5 text-sm font-semibold text-[#2B4C7E] whitespace-nowrap shrink-0 hover:bg-[#EDF2F8]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>.md</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {copyError && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] px-3.5 py-2 text-sm font-semibold text-[#8C3B24]"
            >
              {copyError}
            </p>
          )}
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E2DACB] bg-[#FCFBF7] p-4 font-sans text-sm leading-relaxed text-[#292524]">
            {content}
          </pre>
        </div>

        <div className="border-t border-[#E2DACB] bg-[#EFEAE0] px-4 py-3 sm:px-5">
          <div className="flex items-start gap-2.5 text-sm leading-relaxed text-[#57534E]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#292524]">
                Come salvare su Google Drive o pubblicare su Amazon KDP
              </p>
              <p className="mt-0.5">
                Premi <strong className="text-[#292524]">Stampa / PDF</strong> per salvare il libro impaginato oppure usa il collegamento diretto a <strong className="text-[#292524]">Google Drive</strong> nella scheda Salva per generare subito Google Doc, PDF e copertina pronti per Amazon KDP. Non condividere mai password o codici.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
