'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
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
  IDEA_CATEGORY_LABELS,
  type ProjectState,
} from '@/lib/editorial';
import {
  prepareFileForBookAnalysis,
  type AnalyzedImportResult,
  type PreparedImportFile,
} from '@/lib/fileImport';
import { playSuccessChime } from '@/lib/voiceAudio';
import { fetchWithFirebaseIdToken } from '@/lib/firebase';
import MobileVoiceComposer from './MobileVoiceComposer';

interface DocumentImportPanelProps {
  projectState: ProjectState;
  largeTextMode?: boolean;
  speakingItemId: string | null;
  autoReadReplies: boolean;
  isSyncingNotebookLm?: boolean;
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
  const [showReadTranscript, setShowReadTranscript] = useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);

  const handleSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);
    setImportSuccessMessage(null);
    setIsPreparing(true);

    try {
      const nextPrepared: PreparedImportFile[] = [];
      const errors: string[] = [];
      let maxImportPayloadBytes = 2_500_000;

      try {
        const limitsResponse = await fetch('/api/analyze-files', {
          method: 'GET',
          cache: 'no-store',
        });
        if (limitsResponse.ok) {
          const limits = (await limitsResponse.json()) as {
            maxFileBytes?: number;
          };
          if (
            typeof limits.maxFileBytes === 'number' &&
            Number.isFinite(limits.maxFileBytes) &&
            limits.maxFileBytes > 0
          ) {
            maxImportPayloadBytes = limits.maxFileBytes;
          }
        }
      } catch {
        // Usa il limite conservativo se il controllo capacità non è raggiungibile.
      }

      for (const file of Array.from(fileList)) {
        if (queuedFiles.length + nextPrepared.length >= 8) {
          errors.push('Puoi caricare fino a 8 file per volta.');
          break;
        }
        try {
          const item = await prepareFileForBookAnalysis(file);
          const payloadBytes =
            item.kind === 'text'
              ? new TextEncoder().encode(item.textContent || '').byteLength
              : Math.max(
                  0,
                  Math.floor(((item.base64Data || '').length * 3) / 4) -
                    ((item.base64Data || '').endsWith('==')
                      ? 2
                      : (item.base64Data || '').endsWith('=')
                        ? 1
                        : 0)
                );
          if (payloadBytes > maxImportPayloadBytes) {
            throw new Error(
              `Il contenuto di «${file.name}» supera il limite attivo di ${(maxImportPayloadBytes / (1024 * 1024)).toFixed(1)} MB. Per documenti più grandi serve abilitare il caricamento esteso nel progetto.`
            );
          }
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

  const handleReadPages = async () => {
    if (queuedFiles.length === 0 || isAnalyzing) return;
    setIsAnalyzing(true);
    setFileError(null);
    setImportSuccessMessage(null);

    try {
      const requestPayload = {
        files: queuedFiles,
        authorNote: authorNote.trim(),
        generateChapters,
        bookId: projectState.id,
      };
      const requestBody = JSON.stringify(requestPayload);
      const requestBytes = new TextEncoder().encode(requestBody).byteLength;
      let maxRequestBytes = 4_000_000;

      try {
        const limitsResponse = await fetch('/api/analyze-files', {
          method: 'GET',
          cache: 'no-store',
        });
        if (limitsResponse.ok) {
          const limits = (await limitsResponse.json()) as {
            maxRequestBytes?: number;
          };
          if (
            typeof limits.maxRequestBytes === 'number' &&
            Number.isFinite(limits.maxRequestBytes) &&
            limits.maxRequestBytes > 0
          ) {
            maxRequestBytes = limits.maxRequestBytes;
          }
        }
      } catch {
        // Usa il limite conservativo se il controllo capacità non è raggiungibile.
      }

      if (requestBytes > maxRequestBytes) {
        const maxMegabytes = (maxRequestBytes / (1024 * 1024)).toFixed(1);
        setFileError(
          `I file selezionati occupano ${(requestBytes / (1024 * 1024)).toFixed(1)} MB. Il limite configurato per questo caricamento è ${maxMegabytes} MB. Riduci il numero di file o dividili in più invii.`
        );
        return;
      }

      const res = await fetchWithFirebaseIdToken('/api/analyze-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      });
      const responseText = await res.text();
      let data: (AnalyzedImportResult & { error?: string }) | null = null;
      try {
        data = JSON.parse(responseText) as AnalyzedImportResult & { error?: string };
      } catch {
        // Vercel può rispondere con una pagina di errore quando il gateway rifiuta il payload.
      }

      if (!res.ok || !data || data.error || !data.summaryForUncle) {
        const fallbackError =
          res.status === 413
            ? 'Il server ha rifiutato i file perché la richiesta supera il limite configurato. Riduci il numero o la dimensione dei documenti.'
            : 'Non sono riuscito a leggere queste pagine. Riprova tra poco.';
        setFileError(data?.error || fallbackError);
        return;
      }

      setAnalysis(data);
      setSelectedSourceIndices(
        Array.isArray(data.extractedSources)
          ? data.extractedSources.map((_, idx) => idx)
          : []
      );
      setShowReadTranscript(false);
      playSuccessChime();

      if (autoReadReplies) {
        const spokenSummary = `${data.summaryForUncle} ${
          data.proposedChapters.length > 0
            ? `Ho preparato ${data.proposedChapters.length} ${
                data.proposedChapters.length === 1 ? 'capitolo pronto' : 'capitoli pronti'
              } da confermare.`
            : ''
        }`.trim();
        onSpeakText(spokenSummary, 'page-analysis-summary');
      }
    } catch {
      setFileError('Connessione assente durante la lettura delle pagine. Riprova tra un momento.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleSourceIndex = (idx: number) => {
    setSelectedSourceIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleConfirmApply = async () => {
    if (!analysis || isApplying) return;
    setIsApplying(true);
    setFileError(null);
    try {
      await onApplyImportedResult(
        analysis,
        selectedSourceIndices,
        generateChapters,
        false
      );
      playSuccessChime();
      const savedCount = selectedSourceIndices.length;
      const chapCount = generateChapters ? analysis.proposedChapters.length : 0;
      setImportSuccessMessage(
        `Fatto! Salvati ${savedCount} appunti${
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
          : 'Errore durante il salvataggio dei testi letti.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <section
      id="document-ocr-uploader"
      aria-label="Aggiungi foto di pagine o documenti"
      className="rounded-2xl border border-[#767066] bg-[#FFFFFF] p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFE9DE] text-[#6E3418]">
          <FileUp className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-normal tracking-[-0.015em] text-[#141413] sm:text-2xl">
            Aggiungi Foto di Pagine o Documenti
          </h2>
          <p
            className={`mt-1 leading-relaxed text-[#4E4B45] ${
              largeTextMode ? 'text-[15px] sm:text-base' : 'text-sm'
            }`}
          >
            Hai quaderni scritti a mano, lettere, ritagli o documenti già pronti? Scatta una foto o sceglili dal dispositivo: li leggo io, li metto in ordine e preparo i capitoli.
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

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#F5F0E8] px-3.5 py-2 text-sm font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-55"
        >
          <Camera className="h-4 w-4 shrink-0 text-[#6E3418]" aria-hidden="true" />
          <span>Scatta foto a una pagina</span>
        </button>

        <button
          type="button"
          onClick={() => filePickerInputRef.current?.click()}
          disabled={isPreparing || isAnalyzing}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#181715] px-3.5 py-2 text-sm font-medium text-[#FAF9F5] hover:bg-[#252320] disabled:opacity-55"
        >
          {isPreparing ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          ) : (
            <FileUp className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          )}
          <span>{isPreparing ? 'Preparo i file...' : 'Scegli foto o documento'}</span>
        </button>
      </div>

      {fileError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{fileError}</span>
        </div>
      )}

      {importSuccessMessage && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-[#1F5130]/30 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{importSuccessMessage}</span>
        </div>
      )}

      {queuedFiles.length > 0 && !analysis && (
        <div className="mt-4 space-y-3 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-[#141413]">
              Pagine pronte da leggere (<span className="font-mono tabular-nums">{queuedFiles.length}/8</span>):
            </p>
            <button
              type="button"
              onClick={() => setQueuedFiles([])}
              className="min-h-[44px] rounded-lg px-2.5 py-1 text-xs font-medium text-[#8F2D2D] hover:bg-[#FFFFFF]"
            >
              Svuota elenco
            </button>
          </div>

          <ul className="space-y-1.5">
            {queuedFiles.map((file) => (
              <li
                key={file.id}
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[#767066] bg-[#FFFFFF] px-3 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {file.kind === 'image' ? (
                    <ImageIcon className="h-4 w-4 shrink-0 text-[#6E3418]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-[#1F5130]" aria-hidden="true" />
                  )}
                  <span className="truncate text-sm font-medium text-[#141413]">
                    {file.fileName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQueuedFiles((prev) => prev.filter((item) => item.id !== file.id))
                  }
                  aria-label={`Rimuovi ${file.fileName}`}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-[#767066] px-2.5 py-1 text-xs font-medium text-[#8F2D2D] hover:bg-[#FDF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Togli</span>
                </button>
              </li>
            ))}
          </ul>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#141413] sm:text-sm">
              Vuoi dirmi a voce cosa c’è in queste pagine? (facoltativo)
            </p>
            <MobileVoiceComposer
              id="page-author-note"
              value={authorNote}
              onChange={setAuthorNote}
              onSubmit={() => void handleReadPages()}
              isSubmitting={isAnalyzing}
              placeholder="Es. Sono lettere del 1972 o pagine del mio quaderno..."
              submitLabel={isAnalyzing ? 'Leggo...' : 'Leggi e Metti in Ordine'}
              largeTextMode={largeTextMode}
            />
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={generateChapters}
            onClick={() => setGenerateChapters((prev) => !prev)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-2 text-left text-sm font-medium text-[#141413]"
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                generateChapters
                  ? 'border-[#7E3A1B] bg-[#7E3A1B] text-[#FFFFFF]'
                  : 'border-[#4E4B45] bg-[#FFFFFF] text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>Prepara anche i capitoli ordinati in «Il Mio Libro»</span>
          </button>

          <button
            type="button"
            onClick={() => void handleReadPages()}
            disabled={isAnalyzing}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#7E3A1B] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-60"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Sto leggendo e mettendo in ordine...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Leggi pagine e metti in ordine</span>
              </>
            )}
          </button>
        </div>
      )}

      {analysis && (
        <div className="mt-4 space-y-3.5 rounded-xl border border-[#767066] bg-[#F5F0E8] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="space-y-0.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#1F5130]">
                Pagine lette · Controlla e salva
              </p>
              <h3 className="font-serif text-xl font-normal text-[#141413]">
                Ecco cosa ho letto nei tuoi fogli
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onSpeakText(analysis.summaryForUncle, 'page-analysis-summary')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium sm:text-sm ${
                speakingItemId === 'page-analysis-summary'
                  ? 'border-[#181715] bg-[#181715] text-[#FAF9F5]'
                  : 'border-[#767066] bg-[#FFFFFF] text-[#141413]'
              }`}
            >
              <Volume2 className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
              <span>
                {speakingItemId === 'page-analysis-summary'
                  ? 'Ferma audio'
                  : 'Ascolta riepilogo'}
              </span>
            </button>
          </div>

          <p
            className={`leading-relaxed text-[#252523] ${
              largeTextMode ? 'text-base sm:text-[17px]' : 'text-sm sm:text-[15px]'
            }`}
          >
            {analysis.summaryForUncle}
          </p>

          {analysis.suggestedOrderNote && (
            <p className="rounded-xl border border-[#767066] bg-[#FFFFFF] px-3 py-2 text-sm text-[#4E4B45]">
              <strong className="text-[#141413]">Ordine consigliato:</strong> {analysis.suggestedOrderNote}
            </p>
          )}

          {analysis.filesReport.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowReadTranscript((p) => !p)}
                aria-expanded={showReadTranscript}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#767066] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413] sm:text-sm"
              >
                {showReadTranscript ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {showReadTranscript
                    ? 'Nascondi il testo trascritto'
                    : `Controlla il testo letto (${analysis.filesReport.length})`}
                </span>
              </button>

              {showReadTranscript && (
                <div className="mt-2.5 space-y-2">
                  {analysis.filesReport.map((rep, idx) => (
                    <div
                      key={`${rep.fileName}-${idx}`}
                      className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-3.5"
                    >
                      <p className="font-mono text-xs font-medium text-[#6E3418]">
                        {rep.fileName} · {rep.detectedDateOrPeriod}
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#3D3D3A]">
                        {rep.ocrTranscript}
                      </p>
                      {rep.missingDetails.length > 0 && (
                        <p className="mt-1.5 text-xs font-medium text-[#8F2D2D]">
                          Da chiarire: {rep.missingDetails.join(' · ')}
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
              <p className="text-sm font-medium text-[#141413]">
                Appunti pronti da salvare ({selectedSourceIndices.length} di{' '}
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
                          ? 'border-[#7E3A1B] bg-[#FFFFFF]'
                          : 'border-[#767066] bg-[#FAF9F5] opacity-75'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          checked
                            ? 'border-[#7E3A1B] bg-[#7E3A1B] text-[#FFFFFF]'
                            : 'border-[#4E4B45] bg-[#FFFFFF] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#6E3418]">
                          {IDEA_CATEGORY_LABELS[src.category]}
                        </p>
                        <p className="font-serif text-base font-medium text-[#141413]">
                          {src.title}
                        </p>
                        <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-[#4E4B45] sm:text-sm">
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
            <div className="space-y-1.5 rounded-xl border border-[#767066] bg-[#FFFFFF] p-3.5">
              <div className="flex items-center gap-1.5 text-sm font-medium text-[#6E3418]">
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Capitoli pronti per «Il Mio Libro» (
                  {analysis.proposedChapters.length}):
                </span>
              </div>
              <ul className="space-y-1 pl-1 text-sm text-[#3D3D3A]">
                {analysis.proposedChapters.map((ch, idx) => (
                  <li key={`${ch.title}-${idx}`}>
                    <strong className="text-[#141413]">{idx + 1}. {ch.title}</strong> — {ch.summary}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleConfirmApply()}
            disabled={
              isApplying ||
              (selectedSourceIndices.length === 0 &&
                (!generateChapters || analysis.proposedChapters.length === 0))
            }
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F] disabled:opacity-55"
          >
            {isApplying ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>Conferma e salva nel tuo libro</span>
          </button>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              disabled={isApplying}
              className="min-h-[44px] rounded-lg px-2.5 py-1 text-xs font-medium text-[#4E4B45] underline underline-offset-4 hover:text-[#141413]"
            >
              Annulla e scegli altre pagine
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
