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
  largeTextMode = true,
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
      className="rounded-2xl border-2 border-[#1E3A8A]/40 bg-white p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#1E3A8A]">
          <FileUp className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-serif text-xl font-bold text-[#111827] sm:text-2xl">
            Carica Foto, PDF o File già pronti (OCR Libro)
          </h2>
          <p
            className={`mt-1 leading-relaxed text-[#374151] ${
              largeTextMode ? 'text-[17px]' : 'text-[15px]'
            }`}
          >
            Hai quaderni scritti a mano, lettere, foto di pagine, PDF o file Word? Scatta una foto o scegli i file qui: li leggo io, metto in ordine i ricordi per <strong>NotebookLM</strong> e preparo i capitoli.
          </p>
        </div>
      </div>

      {/* Input nascosti: 1 per fotocamera diretta, 1 per file/libreria multipla */}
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

      {/* 2 pulsanti giganti noob-friendly */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl border-2 border-[#1E3A8A] bg-[#EEF2FF] px-4 py-3 text-[17px] font-bold text-[#172554] hover:bg-[#E0E7FF] disabled:opacity-55"
        >
          <Camera className="h-6 w-6 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <span>Scatta foto di una pagina</span>
        </button>

        <button
          type="button"
          onClick={() => filePickerInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl bg-[#1E3A8A] px-4 py-3 text-[17px] font-bold text-white hover:bg-[#172554] disabled:opacity-55"
        >
          {isPreparing ? (
            <Loader2 className="h-6 w-6 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <FileUp className="h-6 w-6 shrink-0" aria-hidden="true" />
          )}
          <span>{isPreparing ? 'Preparo i file...' : 'Scegli Foto, PDF o Word'}</span>
        </button>
      </div>

      {fileError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-2xl border border-[#7C2D12]/40 bg-[#FEF2F2] p-3.5 text-[16px] font-bold text-[#7C2D12]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{fileError}</span>
        </div>
      )}

      {importSuccessMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border-2 border-[#14532D]/40 bg-[#F0FDF4] p-4 text-[17px] font-bold text-[#14532D]"
        >
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{importSuccessMessage}</span>
        </div>
      )}

      {/* Elenco file pronti per lettura OCR */}
      {queuedFiles.length > 0 && !analysis && (
        <div className="mt-4 space-y-4 rounded-2xl border-2 border-[#D6CEBE] bg-[#FAF8F4] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[17px] font-bold text-[#111827]">
              File pronti da leggere ({queuedFiles.length}/8):
            </p>
            <button
              type="button"
              onClick={() => setQueuedFiles([])}
              className="min-h-[42px] rounded-xl px-3 py-1 text-[15px] font-bold text-[#7C2D12] hover:bg-white"
            >
              Svuota elenco
            </button>
          </div>

          <ul className="space-y-2">
            {queuedFiles.map((file) => (
              <li
                key={file.id}
                className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-[#D6CEBE] bg-white px-3.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {file.kind === 'image' ? (
                    <ImageIcon className="h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
                  )}
                  <span className="truncate text-[16px] font-semibold text-[#111827]">
                    {file.fileName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQueuedFiles((prev) => prev.filter((item) => item.id !== file.id))
                  }
                  aria-label={`Rimuovi ${file.fileName}`}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[#D6CEBE] px-3 py-1 text-[14px] font-bold text-[#7C2D12] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Togli</span>
                </button>
              </li>
            ))}
          </ul>

          <div>
            <p className="mb-1.5 text-[15px] font-bold text-[#111827]">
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
            className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border-2 border-[#D6CEBE] bg-white px-3.5 py-2.5 text-left text-[16px] font-bold text-[#111827]"
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
                generateChapters
                  ? 'border-[#14532D] bg-[#14532D] text-white'
                  : 'border-[#9CA3AF] bg-white text-transparent'
              }`}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>Prepara anche i capitoli ordinati in «Il Mio Libro»</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunOcrAnalysis()}
            disabled={isAnalyzing}
            className="inline-flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#14532D] px-5 py-3 text-[18px] font-bold text-white hover:bg-[#0F3F22] disabled:opacity-60"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin shrink-0" aria-hidden="true" />
                <span>Leggo ogni parola e metto in ordine...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Leggi tutto con OCR e Riordina per il Libro</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Risultato OCR + Riordino: sempre approvato dall'uomo prima di salvare */}
      {analysis && (
        <div className="mt-5 space-y-4 rounded-2xl border-2 border-[#14532D]/45 bg-[#F0FDF4]/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[14px] font-bold uppercase tracking-wide text-[#14532D]">
                Lettura OCR completata · Controlla e conferma
              </p>
              <h3 className="font-serif text-xl font-bold text-[#111827] sm:text-2xl">
                Ecco cosa ho letto nei tuoi file
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onSpeakText(analysis.summaryForUncle, 'ocr-analysis-summary')}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[16px] font-bold ${
                speakingItemId === 'ocr-analysis-summary'
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                  : 'border-[#1E3A8A] bg-white text-[#172554]'
              }`}
            >
              <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {speakingItemId === 'ocr-analysis-summary'
                  ? 'Ferma audio'
                  : 'Ascolta riepilogo'}
              </span>
            </button>
          </div>

          <p
            className={`leading-relaxed text-[#111827] ${
              largeTextMode ? 'text-[19px]' : 'text-[17px]'
            }`}
          >
            {analysis.summaryForUncle}
          </p>

          {analysis.suggestedOrderNote && (
            <p className="rounded-xl border border-[#D6CEBE] bg-white px-3.5 py-2.5 text-[16px] font-medium text-[#1F2937]">
              <strong>Ordine proposto:</strong> {analysis.suggestedOrderNote}
            </p>
          )}

          {/* Trascrizione OCR pagina per pagina espandibile */}
          {analysis.filesReport.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowOcrTranscript((p) => !p)}
                aria-expanded={showOcrTranscript}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#9CA3AF] bg-white px-4 py-2 text-[15px] font-bold text-[#111827]"
              >
                {showOcrTranscript ? (
                  <ChevronUp className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                )}
                <span>
                  {showOcrTranscript
                    ? 'Nascondi testo letto pagina per pagina (OCR)'
                    : `Controlla testo letto pagina per pagina (${analysis.filesReport.length} file)`}
                </span>
              </button>

              {showOcrTranscript && (
                <div className="mt-3 space-y-3">
                  {analysis.filesReport.map((rep, idx) => (
                    <div
                      key={`${rep.fileName}-${idx}`}
                      className="rounded-xl border border-[#D6CEBE] bg-white p-4"
                    >
                      <p className="text-[15px] font-bold text-[#172554]">
                        {rep.fileName} · {rep.detectedDateOrPeriod}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-[16px] leading-relaxed text-[#111827]">
                        {rep.ocrTranscript}
                      </p>
                      {rep.missingDetails.length > 0 && (
                        <p className="mt-2 text-[14px] font-bold text-[#9A3412]">
                          Da verificare: {rep.missingDetails.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Ricordi estratti selezionabili */}
          {analysis.extractedSources.length > 0 && (
            <div className="space-y-2">
              <p className="text-[16px] font-bold text-[#111827]">
                Ricordi e fatti pronti da salvare ({selectedSourceIndices.length} di{' '}
                {analysis.extractedSources.length}):
              </p>
              <div className="space-y-2">
                {analysis.extractedSources.map((src, idx) => {
                  const checked = selectedSourceIndices.includes(idx);
                  return (
                    <button
                      key={`${src.title}-${idx}`}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleSourceIndex(idx)}
                      className={`flex min-h-[54px] w-full items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors ${
                        checked
                          ? 'border-[#14532D] bg-white'
                          : 'border-[#D6CEBE] bg-[#FAF8F4] opacity-75'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
                          checked
                            ? 'border-[#14532D] bg-[#14532D] text-white'
                            : 'border-[#9CA3AF] bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold text-[#172554]">
                          {FACT_TYPE_LABELS[src.factType]} ·{' '}
                          {IDEA_CATEGORY_LABELS[src.category]}
                        </p>
                        <p className="font-serif text-[18px] font-bold text-[#111827]">
                          {src.title}
                        </p>
                        <p className="mt-1 line-clamp-3 text-[15px] leading-relaxed text-[#374151]">
                          {src.content}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Capitoli proposti */}
          {generateChapters && analysis.proposedChapters.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[#1E3A8A]/30 bg-white p-3.5">
              <div className="flex items-center gap-2 text-[16px] font-bold text-[#172554]">
                <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  Capitoli ordinati pronti per «Il Mio Libro» (
                  {analysis.proposedChapters.length}):
                </span>
              </div>
              <ul className="space-y-1.5 pl-1 text-[16px] text-[#111827]">
                {analysis.proposedChapters.map((ch, idx) => (
                  <li key={`${ch.title}-${idx}`}>
                    <strong>{idx + 1}. {ch.title}</strong> — {ch.summary}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Pulsanti finali di conferma umana */}
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleConfirmApply(false)}
              disabled={
                isApplying ||
                isSyncingNotebookLm ||
                (selectedSourceIndices.length === 0 &&
                  (!generateChapters || analysis.proposedChapters.length === 0))
              }
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#14532D] px-4 py-3 text-[16px] font-bold text-white hover:bg-[#0F3F22] disabled:opacity-55"
            >
              {isApplying ? (
                <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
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
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#1E3A8A] px-4 py-3 text-[16px] font-bold text-white hover:bg-[#172554] disabled:opacity-55"
            >
              {isSyncingNotebookLm ? (
                <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <BookMarked className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <span>Salva e invia a NotebookLM</span>
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              disabled={isApplying}
              className="min-h-[44px] rounded-xl px-3 py-1.5 text-[15px] font-bold text-[#374151] underline underline-offset-4 hover:text-[#111827]"
            >
              Annulla e scegli altri file
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
