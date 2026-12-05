'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Send, Square, Volume2, VolumeX } from 'lucide-react';

interface MobileVoiceComposerProps {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  placeholder?: string;
  submitLabel?: string;
  autoReadReplies?: boolean;
  onToggleAutoRead?: () => void;
  showSaveDraftButton?: boolean;
  onSaveDraftOnly?: () => void;
  saveDraftLabel?: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Errore nella lettura dell’audio.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/aac',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export default function MobileVoiceComposer({
  id = 'voice-composer-input',
  value,
  onChange,
  onSubmit,
  isSubmitting,
  placeholder = 'Racconta qui a voce o scrivi...',
  submitLabel = 'Invia',
  autoReadReplies,
  onToggleAutoRead,
  showSaveDraftButton = false,
  onSaveDraftOnly,
  saveDraftLabel = 'Salva subito',
}: MobileVoiceComposerProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const stopStreamTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignora
        }
      }
      stopStreamTracks();
    };
  }, []);

  const handleTranscribeBlob = async (blob: Blob, mimeType: string) => {
    if (blob.size < 250) {
      setVoiceError('Registrazione troppo breve: prova a parlare per qualche secondo.');
      return;
    }

    setIsTranscribing(true);
    setVoiceError(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: mimeType || blob.type || 'audio/webm',
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setVoiceError(
          data.error || 'Non ho capito bene le parole. Riprova a parlare oppure scrivi qui.'
        );
        return;
      }

      const prev = valueRef.current.trim();
      const nextText = prev ? `${prev} ${data.text.trim()}` : data.text.trim();
      onChange(nextText);
    } catch {
      setVoiceError('Connessione assente per la voce. Puoi scrivere direttamente qui.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const stopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopStreamTracks();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setVoiceError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(
        'Microfono non disponibile qui. Scrivi pure o usa il microfono della tastiera del telefono.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const supportedMime = pickSupportedAudioMimeType();
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const usedMime = recorder.mimeType || supportedMime || 'audio/webm';
        const fullBlob = new Blob(chunksRef.current, { type: usedMime });
        chunksRef.current = [];
        stopStreamTracks();
        void handleTranscribeBlob(fullBlob, usedMime);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(400);
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopStreamTracks();
      setIsRecording(false);
      setVoiceError('Serve il permesso del microfono per registrare la tua voce.');
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && value.trim() && !isSubmitting) {
      e.preventDefault();
      onSubmit();
    }
  };

  const hasText = Boolean(value.trim());

  return (
    <div className="space-y-2">
      {voiceError && (
        <p
          role="alert"
          className="rounded-xl border border-[#7C2D12]/35 bg-[#FEF2F2] px-3.5 py-2 text-sm font-semibold text-[#7C2D12]"
        >
          {voiceError}
        </p>
      )}

      {/* Barra unica stile Gemini: pulita, spaziosa, 1 solo contenitore arrotondato */}
      <div className="rounded-3xl border-2 border-[#C7BFA8] bg-white px-3.5 py-2.5 shadow-sm focus-within:border-[#1E3A8A]">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <textarea
          id={id}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSubmitting || isTranscribing}
          placeholder={
            isTranscribing
              ? 'Sto scrivendo le tue parole...'
              : isRecording
                ? 'Parla pure con calma, ti sto ascoltando...'
                : placeholder
          }
          className="w-full resize-none bg-transparent px-1 py-1 text-[17px] leading-relaxed text-[#111827] placeholder:text-[#4B5563] focus:outline-none sm:text-[18px]"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {typeof autoReadReplies === 'boolean' && onToggleAutoRead && (
              <button
                type="button"
                onClick={onToggleAutoRead}
                aria-pressed={autoReadReplies}
                aria-label={
                  autoReadReplies
                    ? 'Disattiva lettura automatica a voce'
                    : 'Attiva lettura automatica a voce'
                }
                className={`inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-2xl border px-3 py-1.5 text-sm font-bold transition-colors ${
                  autoReadReplies
                    ? 'border-[#1E3A8A] bg-[#EEF2FF] text-[#172554]'
                    : 'border-[#D6CEBE] bg-[#FAF8F4] text-[#111827] hover:bg-[#F3EFE6]'
                }`}
              >
                {autoReadReplies ? (
                  <Volume2 className="h-5 w-5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-5 w-5 shrink-0 text-[#374151]" aria-hidden="true" />
                )}
                <span>{autoReadReplies ? 'Voce sì' : 'Voce no'}</span>
              </button>
            )}

            {showSaveDraftButton && onSaveDraftOnly && (
              <button
                type="button"
                onClick={onSaveDraftOnly}
                disabled={isSubmitting || isTranscribing || !hasText}
                className="inline-flex min-h-[48px] items-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#1E3A8A] bg-white px-4 py-2 text-sm font-bold text-[#172554] hover:bg-[#EEF2FF] disabled:opacity-45"
              >
                <span>{saveDraftLabel}</span>
              </button>
            )}
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#7C2D12] px-4 py-2 text-base font-bold text-white hover:bg-[#5F220E]"
              >
                <Square className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                <span>Stop ({formatDuration(recordSeconds)})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={isSubmitting || isTranscribing}
                aria-label="Parla al microfono"
                className="inline-flex min-h-[50px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#1E3A8A] px-4 py-2 text-base font-bold text-white hover:bg-[#172554] disabled:opacity-60"
              >
                {isTranscribing ? (
                  <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                )}
                <span>{isTranscribing ? 'Scrivo...' : 'Parla'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isRecording) stopRecording();
                onSubmit();
              }}
              disabled={isSubmitting || isTranscribing || !hasText}
              aria-label={submitLabel}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#14532D] px-4 py-2 text-base font-bold text-white transition-colors hover:bg-[#0F3F22] disabled:bg-[#9CA3AF] disabled:text-white"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
