'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  FACT_TYPE_LABELS,
  IDEA_CATEGORY_LABELS,
  type ProjectState,
} from '@/lib/editorial';
import {
  prepareFileForBookAnalysis,
  type AnalyzedImportResult,
  type PreparedImportFile,
} from '@/lib/fileImport';
import { playSuccessChime } from '@/lib/voiceAudio';
import MobileVoiceComposer from './MobileVoiceComposer';

interface DocumentImportPanelProps {
  projectState: ProjectState;
  largeTextMode?: boolean;
  speakingItemId: string | null;
  autoReadReplies: boolean;
  isSyncingNotebookLm: boolean;
  onSpeakText: (text: string, itemId: string) => void;
  onApplyImportedResult: (
    result: AnalyzedImportResult,
    selectedSourceIndices: number[],
    includeProposedChapters: boolean,
    alsoSyncNotebookLm: boolean
  ) => Promise<void>;
}

export default function DocumentImportPanel({
  projectState,
  largeTextMode = false,
  speakingItemId,
  autoReadReplies,
  isSyncingNotebookLm,
  onSpeakText,
  onApplyImportedResult,
}: DocumentImportPanelProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const filePickerInputRef = useRef<HTMLInputElement | null>(null);

  const [queuedFiles, setQueuedFiles] = useState<PreparedImportFile[]>([]);
  const [authorNote, setAuthorNote] = useState('');
  const [generateChapters, setGenerateChapters] = useState(true);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzedImportResult | null>(null);
  const [selectedSourceIndices, setSelectedSourceIndices] = useState<number[]>([]);
  const [showOcrTranscript, setShowOcrTranscript] = useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);

  const handleSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);
    setImportSuccessMessage(null);
    setIsPreparing(true);

    try {
      const nextPrepared: PreparedImportFile[] = [];
      const errors: string[] = [];

      for (const file of Array.from(fileList)) {
        if (queuedFiles.length + nextPrepared.length >= 8) {
          errors.push('Puoi caricare fino a 8 file per volta.');
          break;
        }
        try {
          const item = await prepareFileForBookAnalysis(file);
          nextPrepared.push(item);
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Impossibile leggere il file «${file.name}».`
          );
        }
      }

      if (nextPrepared.length > 0) {
        setQueuedFiles((prev) => [...prev, ...nextPrepared].slice(0, 8));
        setAnalysis(null);
      }
      if (errors.length > 0) {
        setFileError(errors.join(' '));
      }
    } finally {
      setIsPreparing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (filePickerInputRef.current) filePickerInputRef.current.value = '';
    }
  };

  const handleRunOcrAnalysis = async () => {
    if (queuedFiles.length === 0 || isAnalyzing) return;
    setIsAnalyzing(true);
    setFileError(null);
    setImportSuccessMessage(null);

    try {
      const res = await fetch('/api/analyze-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: queuedFiles,
          authorNote: authorNote.trim(),
          generateChapters,
          projectState,
        }),
      });
      const data = (await res.json()) as AnalyzedImportResult & { error?: string };
      if (!res.ok || data.error || !data.summaryForUncle) {
        setFileError(
          data.error || 'Non sono riuscito ad analizzare questi file. Riprova tra poco.'
        );
        return;
      }

      setAnalysis(data);
      setSelectedSourceIndices(data.extractedSources.map((_, idx) => idx));
      setShowOcrTranscript(false);
      playSuccessChime();

      if (autoReadReplies) {
        const spokenSummary = `${data.summaryForUncle} ${
          data.proposedChapters.length > 0
            ? `Ho preparato ${data.proposedChapters.length} ${
                data.proposedChapters.length === 1 ? 'capitolo pronto' : 'capitoli pronti'
              } da confermare.`
            : ''
        }`.trim();
        onSpeakText(spokenSummary, 'ocr-analysis-summary');
      }
    } catch {
      setFileError('Connessione assente durante la lettura dei file. Riprova tra un momento.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleSourceIndex = (idx: number) => {
    setSelectedSourceIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleConfirmApply = async (alsoSyncNotebookLm: boolean) => {
    if (!analysis || isApplying) return;
    setIsApplying(true);
    setFileError(null);
    try {
      await onApplyImportedResult(
        analysis,
        selectedSourceIndices,
        generateChapters,
        alsoSyncNotebookLm
      );
      playSuccessChime();
      const savedCount = selectedSourceIndices.length;
      const chapCount = generateChapters ? analysis.proposedChapters.length : 0;
      setImportSuccessMessage(
        alsoSyncNotebookLm
          ? `Fatto! Salvati ${savedCount} ricordi${
              chapCount > 0 ? ` e ${chapCount} capitoli` : ''
            } e avviato l’invio verso Google NotebookLM.`
          : `Fatto! Salvati ${savedCount} ricordi${
              chapCount > 0 ? ` e ${chapCount} capitoli pronti in «Il Mio Libro»` : ''
            }.`
      );
      setQueuedFiles([]);
      setAuthorNote('');
      setAnalysis(null);
      setSelectedSourceIndices([]);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio dei testi estratti.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <section
      id="document-ocr-uploader"
      aria-label="Carica foto, PDF o file già pronti con lettura OCR"
      className="rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF2F8] text-[#2B4C7E]">
          <FileUp className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="font-serif text-lg font-semibold text-[#292524] sm:text-xl">
            Carica Foto, PDF o File (OCR Libro)
          </h2>
          <p
            className={`mt-1 leading-relaxed text-[#57534E] ${
              largeTextMode ? 'text-[15px] sm:text-base' : 'text-sm'
            }`}
          >
            Hai quaderni scritti a mano, lettere, foto di pagine, PDF o Word? Caricali qui: li leggo io, ordino i ricordi per <strong>NotebookLM</strong> e preparo i capitoli.
          </p>
        </div>
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleSelectedFiles(e.target.files)}
        className="sr-only"
      />
      <input
        ref={filePickerInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.docx,.txt,.md,.csv"
        onChange={(e) => void handleSelectedFiles(e.target.files)}
        className="sr-only"
      />

      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#2B4C7E]/35 bg-[#EDF2F8] px-3.5 py-2 text-sm font-semibold text-[#2B4C7E] hover:bg-[#E2EAF4] disabled:opacity-55"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Scatta foto di una pagina</span>
        </button>

        <button
          type="button"
          onClick={() => filePickerInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#1E3A63] disabled:opacity-55"
        >
          {isPreparing ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{isPreparing ? 'Preparo i file...' : 'Scegli Foto, PDF o Word'}</span>
        </button>
      </div>

      {fileError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] p-3 text-sm font-medium text-[#8C3B24]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{fileError}</span>
        </div>
      )}

      {importSuccessMessage && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-[#2F6649]/30 bg-[#EDF5F0] p-3 text-sm font-semibold text-[#2F6649]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{importSuccessMessage}</span>
        </div>
      )}

      {queuedFiles.length > 0 && !analysis && (
        <div className="mt-3.5 space-y-3 rounded-xl border border-[#E2DACB] bg-[#F6F2EA] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#292524]">
              File pronti da leggere ({queuedFiles.length}/8):
            </p>
            <button
              type="button"
              onClick={() => setQueuedFiles([])}
              className="min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#8C3B24] hover:bg-white"
            >
              Svuota elenco
            </button>
          </div>

          <ul className="space-y-1.5">
            {queuedFiles.map((file) => (
              <li
                key={file.id}
                className="flex min-h-[42px] items-center justify-between gap-2 rounded-lg border border-[#E2DACB] bg-white px-3 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {file.kind === 'image' ? (
                    <ImageIcon className="h-4 w-4 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-[#2F6649]" aria-hidden="true" />
                  )}
                  <span className="truncate text-sm font-medium text-[#292524]">
                    {file.fileName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQueuedFiles((prev) => prev.filter((item) => item.id !== file.id))
                  }
                  aria-label={`Rimuovi ${file.fileName}`}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#E2DACB] px-2.5 py-1 text-xs font-semibold text-[#8C3B24] hover:bg-[#FAF0EC]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Togli</span>
                </button>
              </li>
            ))}
          </ul>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#292524] sm:text-sm">
              Vuoi dirmi a voce cosa sono questi file? (facoltativo)
            </p>
            <MobileVoiceComposer
              id="ocr-author-note"
              value={authorNote}
              onChange={setAuthorNote}
              onSubmit={() => void handleRunOcrAnalysis()}
              isSubmitting={isAnalyzing}
              placeholder="Es. Sono lettere del 1972 e pagine del mio diario..."
              submitLabel={isAnalyzing ? 'Analizzo...' : 'Leggi e Riordina'}
              largeTextMode={largeTextMode}
            />
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={generateChapters}
            onClick={() => setGenerateChapters((prev) => !prev)}
            className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl border border-[#D8CFC0] bg-white px-3 py-2 text-left text-sm font-medium text-[#292524]"
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                generateChapters
                  ? 'border-[#2F6649] bg-[#2F6649] text-white'
                  : 'border-[#A8A29E] bg-white text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>Prepara anche i capitoli ordinati in «Il Mio Libro»</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunOcrAnalysis()}
            disabled={isAnalyzing}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#2F6649] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#245039] disabled:opacity-60"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Leggo e metto in ordine...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Leggi tutto con OCR e Riordina</span>
              </>
            )}
          </button>
        </div>
      )}

      {analysis && (
        <div className="mt-4 space-y-3.5 rounded-xl border border-[#2F6649]/35 bg-[#EDF5F0]/55 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#2F6649]">
                Lettura OCR completata · Controlla e conferma
              </p>
              <h3 className="font-serif text-lg font-semibold text-[#292524]">
                Ecco cosa ho letto nei tuoi file
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onSpeakText(analysis.summaryForUncle, 'ocr-analysis-summary')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold sm:text-sm ${
                speakingItemId === 'ocr-analysis-summary'
                  ? 'border-[#2B4C7E] bg-[#2B4C7E] text-white'
                  : 'border-[#2B4C7E]/35 bg-white text-[#2B4C7E]'
              }`}
            >
              <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {speakingItemId === 'ocr-analysis-summary'
                  ? 'Ferma audio'
                  : 'Ascolta riepilogo'}
              </span>
            </button>
          </div>

          <p
            className={`leading-relaxed text-[#292524] ${
              largeTextMode ? 'text-base sm:text-[17px]' : 'text-sm sm:text-[15px]'
            }`}
          >
            {analysis.summaryForUncle}
          </p>

          {analysis.suggestedOrderNote && (
            <p className="rounded-xl border border-[#E2DACB] bg-white px-3 py-2 text-sm text-[#57534E]">
              <strong className="text-[#292524]">Ordine proposto:</strong> {analysis.suggestedOrderNote}
            </p>
          )}

          {analysis.filesReport.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowOcrTranscript((p) => !p)}
                aria-expanded={showOcrTranscript}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8CFC0] bg-white px-3 py-1.5 text-xs font-semibold text-[#292524] sm:text-sm"
              >
                {showOcrTranscript ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {showOcrTranscript
                    ? 'Nascondi testo letto (OCR)'
                    : `Controlla testo letto (${analysis.filesReport.length} file)`}
                </span>
              </button>

              {showOcrTranscript && (
                <div className="mt-2.5 space-y-2">
                  {analysis.filesReport.map((rep, idx) => (
                    <div
                      key={`${rep.fileName}-${idx}`}
                      className="rounded-xl border border-[#E2DACB] bg-white p-3.5"
                    >
                      <p className="text-xs font-semibold text-[#2B4C7E] sm:text-sm">
                        {rep.fileName} · {rep.detectedDateOrPeriod}
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#292524]">
                        {rep.ocrTranscript}
                      </p>
                      {rep.missingDetails.length > 0 && (
                        <p className="mt-1.5 text-xs font-semibold text-[#8C3B24]">
                          Da verificare: {rep.missingDetails.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {analysis.extractedSources.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[#292524]">
                Ricordi pronti da salvare ({selectedSourceIndices.length} di{' '}
                {analysis.extractedSources.length}):
              </p>
              <div className="space-y-1.5">
                {analysis.extractedSources.map((src, idx) => {
                  const checked = selectedSourceIndices.includes(idx);
                  return (
                    <button
                      key={`${src.title}-${idx}`}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleSourceIndex(idx)}
                      className={`flex min-h-[48px] w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                        checked
                          ? 'border-[#2F6649] bg-white'
                          : 'border-[#E2DACB] bg-[#F6F2EA] opacity-75'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          checked
                            ? 'border-[#2F6649] bg-[#2F6649] text-white'
                            : 'border-[#A8A29E] bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#2B4C7E]">
                          {FACT_TYPE_LABELS[src.factType]} ·{' '}
                          {IDEA_CATEGORY_LABELS[src.category]}
                        </p>
                        <p className="font-serif text-base font-semibold text-[#292524]">
                          {src.title}
                        </p>
                        <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                          {src.content}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {generateChapters && analysis.proposedChapters.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-[#2B4C7E]/25 bg-white p-3.5">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#2B4C7E]">
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Capitoli pronti per «Il Mio Libro» (
                  {analysis.proposedChapters.length}):
                </span>
              </div>
              <ul className="space-y-1 pl-1 text-sm text-[#292524]">
                {analysis.proposedChapters.map((ch, idx) => (
                  <li key={`${ch.title}-${idx}`}>
                    <strong>{idx + 1}. {ch.title}</strong> — {ch.summary}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleConfirmApply(false)}
              disabled={
                isApplying ||
                isSyncingNotebookLm ||
                (selectedSourceIndices.length === 0 &&
                  (!generateChapters || analysis.proposedChapters.length === 0))
              }
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#2F6649] px-4 py-2 text-sm font-semibold text-white hover:bg-[#245039] disabled:opacity-55"
            >
              {isApplying ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>Conferma: salva nel Libro</span>
            </button>

            <button
              type="button"
              onClick={() => void handleConfirmApply(true)}
              disabled={
                isApplying ||
                isSyncingNotebookLm ||
                (selectedSourceIndices.length === 0 &&
                  (!generateChapters || analysis.proposedChapters.length === 0))
              }
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#2B4C7E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A63] disabled:opacity-55"
            >
              {isSyncingNotebookLm ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <BookMarked className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>Salva e invia a NotebookLM</span>
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              disabled={isApplying}
              className="min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#57534E] underline underline-offset-4 hover:text-[#292524]"
            >
              Annulla e scegli altri file
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
