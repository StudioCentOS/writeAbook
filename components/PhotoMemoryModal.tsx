'use client';

import React, { useState } from 'react';
import { fetchWithFirebaseIdToken } from '@/lib/firebase';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { BookChapter, IdeaNote } from '@/lib/editorial';
import type { PhotoMemoryPromptResult } from '@/lib/freeEditorialTools';
import MobileVoiceComposer from './MobileVoiceComposer';

export interface PhotoSavePayload {
  idea: Omit<IdeaNote, 'id' | 'createdAt'>;
  alsoCreateChapter: boolean;
  attachToChapterId?: string;
  photoDataUrl?: string;
  eraOrPlaceHint?: string;
}

interface PhotoMemoryModalProps {
  isOpen: boolean;
  bookTitle: string;
  chapters?: BookChapter[];
  defaultChapterId?: string | null;
  onClose: () => void;
  onSaveMemory: (payload: PhotoSavePayload) => Promise<void>;
  onSpeakText?: (text: string, itemId: string) => void;
  speakingItemId?: string | null;
  largeTextMode?: boolean;
}

async function compressImageToJpegBase64(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere la fotografia scelta.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Formato immagine non supportato.'));
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Impossibile elaborare la fotografia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export default function PhotoMemoryModal({
  isOpen,
  bookTitle,
  chapters = [],
  defaultChapterId = null,
  onClose,
  onSaveMemory,
  onSpeakText,
  speakingItemId = null,
  largeTextMode = false,
}: PhotoMemoryModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PhotoMemoryPromptResult | null>(null);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [storyText, setStoryText] = useState('');
  const [alsoChapter, setAlsoChapter] = useState(false);
  const [chapterOverride, setChapterOverride] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedChapterId = chapterOverride !== null ? chapterOverride : defaultChapterId || '';

  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setSavedNotice(null);
    setAnalysis(null);
    setIsAnalyzing(true);
    try {
      const { dataUrl, base64, mimeType } = await compressImageToJpegBase64(file);
      setPreviewUrl(dataUrl);
      const res = await fetchWithFirebaseIdToken('/api/free-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'photo_memory_interview',
          imageBase64: base64,
          mimeType,
          bookTitle,
        }),
      });
      const data = (await res.json()) as {
        result?: PhotoMemoryPromptResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setErrorMessage(
          data.error || 'Non sono riuscito a leggere bene la foto, ma puoi raccontarla lo stesso qui sotto.'
        );
        setMemoryTitle('Ricordo da una fotografia di famiglia');
      } else {
        setAnalysis(data.result);
        setMemoryTitle(data.result.suggestedTitle || 'Ricordo da fotografia');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore nel caricamento della foto.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    const cleanStory = storyText.trim();
    if (!cleanStory || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const prefix = analysis?.visualSummary
        ? `[Ricordo fotografico: ${analysis.visualSummary}]\n\n`
        : '[Ricordo fotografico]\n\n';
      await onSaveMemory({
        idea: {
          title: memoryTitle.trim() || 'Ricordo da fotografia',
          content: `${prefix}${cleanStory}`,
          category: 'ricordo',
          factType: 'ricordo_personale',
        },
        alsoCreateChapter: alsoChapter && !selectedChapterId,
        attachToChapterId: selectedChapterId || undefined,
        photoDataUrl: previewUrl || undefined,
        eraOrPlaceHint: analysis?.eraOrPlaceHint || undefined,
      });
      setSavedNotice(
        selectedChapterId
          ? 'Foto e didascalia allegate al capitolo!'
          : 'Ricordo fotografico salvato nel tuo libro!'
      );
      setStoryText('');
      setChapterOverride(null);
      window.setTimeout(() => {
        setSavedNotice(null);
        onClose();
      }, 900);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile salvare il ricordo.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#141413]/50 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-memory-title"
    >
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-[#767066] bg-[#FAF9F5] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#767066] pb-3.5">
          <div>
            <h2
              id="photo-memory-title"
              className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413] sm:text-[28px]"
            >
              Foto di Famiglia &amp; Ricordo a Voce
            </h2>
            <p className="mt-1 text-sm text-[#4E4B45]">
              Scegli una vecchia foto di famiglia: guardiamola insieme, rispondi a voce e allegala al tuo capitolo con didascalia.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setChapterOverride(null);
              onClose();
            }}
            aria-label="Chiudi finestra foto ricordo"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#767066] bg-white text-[#141413] hover:bg-[#EFE9DE]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#7E3A1B]/50 bg-[#FFFFFF] px-4 py-3 text-sm font-semibold text-[#141413] transition-colors hover:bg-[#FAF2EE]">
            <Camera className="h-5 w-5 text-[#7E3A1B]" aria-hidden="true" />
            <span>{previewUrl ? 'Cambia fotografia' : 'Scegli una fotografia dal telefono o PC'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleFilePick(e)}
              className="sr-only"
            />
          </label>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#8F2D2D]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#8F2D2D]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#1F5130]/25 bg-[#F2F8F4] p-3 text-sm font-medium text-[#1F5130]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          )}

          {isAnalyzing && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#767066] bg-[#EFE9DE] p-4 text-sm font-medium text-[#141413]">
              <Loader2 className="h-4 w-4 animate-spin text-[#7E3A1B]" aria-hidden="true" />
              <span>Guardo la fotografia per preparare qualche domanda gentile...</span>
            </div>
          )}

          {previewUrl && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#767066] bg-white p-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Fotografia scelta per il ricordo"
                  width={800}
                  height={600}
                  className="max-h-56 w-full rounded-lg border border-[#767066] object-cover"
                />
              </div>

              <div className="space-y-2.5 sm:col-span-7">
                {analysis ? (
                  <>
                    <p className="font-serif text-lg font-medium text-[#141413]">
                      {analysis.visualSummary}
                    </p>
                    {analysis.eraOrPlaceHint && (
                      <p className="text-xs font-medium text-[#6E3418]">
                        {analysis.eraOrPlaceHint}
                      </p>
                    )}
                    <div className="space-y-1.5 border-t border-[#767066] pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-[#4E4B45]">
                          Rispondi a voce a queste domande:
                        </p>
                        {onSpeakText && (
                          <button
                            type="button"
                            onClick={() =>
                              onSpeakText(
                                `${analysis.visualSummary} ${analysis.questions.join(' ')}`,
                                'photo-questions'
                              )
                            }
                            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-medium ${
                              speakingItemId === 'photo-questions'
                                ? 'border-[#7E3A1B] bg-[#7E3A1B] text-white'
                                : 'border-[#767066] bg-[#FAF9F5] text-[#141413]'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {speakingItemId === 'photo-questions' ? 'Ferma' : 'Ascolta'}
                            </span>
                          </button>
                        )}
                      </div>
                      <ul className="list-disc space-y-1 pl-4 text-sm text-[#3D3D3A]">
                        {analysis.questions.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#4E4B45]">
                    Raccontami chi c’è in questa fotografia, dove eravate e cosa ti fa ricordare.
                  </p>
                )}
              </div>
            </div>
          )}

          {previewUrl && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="photo-memory-title-input"
                    className="mb-1 block text-xs font-medium text-[#141413] sm:text-sm"
                  >
                    Titolo / Didascalia breve
                  </label>
                  <input
                    id="photo-memory-title-input"
                    type="text"
                    value={memoryTitle}
                    onChange={(e) => setMemoryTitle(e.target.value)}
                    placeholder="Es. Estate a Capri con mamma e papà"
                    className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-white px-3.5 py-2 text-sm text-[#141413]"
                  />
                </div>

                {sortedChapters.length > 0 && (
                  <div>
                    <label
                      htmlFor="photo-chapter-select"
                      className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#141413] sm:text-sm"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#6E3418]" aria-hidden="true" />
                      <span>Allega la foto a un capitolo</span>
                    </label>
                    <select
                      id="photo-chapter-select"
                      value={selectedChapterId}
                      onChange={(e) => setChapterOverride(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#767066] bg-white px-3 py-2 text-sm text-[#141413]"
                    >
                      <option value="">Salva solo tra i ricordi (o crea nuovo capitolo)</option>
                      {sortedChapters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          Cap. {ch.order}: {ch.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <MobileVoiceComposer
                id="photo-memory-voice"
                value={storyText}
                onChange={setStoryText}
                onSubmit={() => void handleSave()}
                isSubmitting={isSaving}
                placeholder="Tocca «Tocca e Parla» per raccontare questa foto a voce..."
                submitLabel={
                  selectedChapterId ? 'Salva ricordo e allega foto' : 'Salva ricordo nel libro'
                }
                largeTextMode={largeTextMode}
              />

              {!selectedChapterId && (
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#141413]">
                  <input
                    type="checkbox"
                    checked={alsoChapter}
                    onChange={(e) => setAlsoChapter(e.target.checked)}
                    className="h-4 w-4 accent-[#7E3A1B]"
                  />
                  <Sparkles className="h-4 w-4 text-[#7E3A1B]" aria-hidden="true" />
                  <span>Trasforma anche subito questo ricordo in una bozza di capitolo</span>
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
