'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, Send, Square, Volume2, VolumeX } from 'lucide-react';
import {
  playMicStartChime,
  playMicStopChime,
  playSuccessChime,
} from '@/lib/voiceAudio';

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
  largeTextMode?: boolean;
}

const MAX_RECORDING_SECONDS = 180;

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
    if (
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime)
    ) {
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
  placeholder = 'Tocca «Parla» o scrivi qui...',
  submitLabel = 'Invia',
  autoReadReplies,
  onToggleAutoRead,
  showSaveDraftButton = false,
  onSaveDraftOnly,
  saveDraftLabel = 'Salva subito',
  largeTextMode = false,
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
  const onChangeRef = useRef(onChange);
  const onSubmitRef = useRef(onSubmit);
  const pendingAutoSubmitRef = useRef(false);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    if (
      pendingAutoSubmitRef.current &&
      !isTranscribing &&
      !isSubmitting &&
      value.trim().length > 0
    ) {
      pendingAutoSubmitRef.current = false;
      playSuccessChime();
      onSubmitRef.current();
    }
  }, [value, isTranscribing, isSubmitting]);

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
      pendingAutoSubmitRef.current = false;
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
        pendingAutoSubmitRef.current = false;
        setVoiceError(
          data.error ||
            'Non ho capito bene le parole. Riprova a parlare oppure scrivi qui.'
        );
        return;
      }

      const prev = valueRef.current.trim();
      const nextText = prev ? `${prev} ${data.text.trim()}` : data.text.trim();
      onChangeRef.current(nextText);
    } catch {
      pendingAutoSubmitRef.current = false;
      setVoiceError('Connessione assente per la voce. Puoi scrivere direttamente qui.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const stopRecording = (autoSubmitAfter: boolean) => {
    pendingAutoSubmitRef.current = autoSubmitAfter;
    playMicStopChime();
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
    pendingAutoSubmitRef.current = false;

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
      playMicStartChime();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            stopRecording(false);
            setVoiceError(
              'Ho fermato la registrazione dopo 3 minuti per salvare bene le tue parole.'
            );
          }
          return next;
        });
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
      playSuccessChime();
      onSubmit();
    }
  };

  const hasText = Boolean(value.trim());

  return (
    <div className="space-y-1.5">
      {voiceError && (
        <p
          role="alert"
          className={`rounded-xl border border-[#8C3B24]/30 bg-[#FAF0EC] px-3 py-2 font-medium text-[#8C3B24] ${
            largeTextMode ? 'text-[15px]' : 'text-xs sm:text-sm'
          }`}
        >
          {voiceError}
        </p>
      )}

      {/* Compositore compatto e riposante: voce o scrittura */}
      <div
        className={`rounded-2xl border bg-[#FCFBF7] px-3 py-2.5 shadow-xs transition-colors ${
          isRecording
            ? 'border-[#2B4C7E] bg-[#F5F8FC]'
            : 'border-[#D8CFC0] focus-within:border-[#2B4C7E]'
        }`}
      >
        {isRecording && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#EDF2F8] px-3 py-1.5 text-[#2B4C7E]">
            <div className="flex items-center gap-2">
              <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold sm:text-sm">
                Ti ascolto... Parla con calma
              </span>
            </div>
            <span className="text-xs font-semibold tabular-nums sm:text-sm">
              {formatDuration(recordSeconds)}
            </span>
          </div>
        )}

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
                ? 'Le tue parole appariranno qui appena finisci...'
                : placeholder
          }
          className={`w-full resize-none bg-transparent px-1 py-0.5 leading-relaxed text-[#292524] placeholder:text-[#78716C] focus:outline-none ${
            largeTextMode ? 'text-[17px] sm:text-[18px]' : 'text-[15px] sm:text-base'
          }`}
        />

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-2">
          <div className="flex items-center gap-1.5">
            {typeof autoReadReplies === 'boolean' && onToggleAutoRead && !isRecording && (
              <button
                type="button"
                onClick={onToggleAutoRead}
                aria-pressed={autoReadReplies}
                aria-label={
                  autoReadReplies
                    ? 'Disattiva lettura automatica a voce'
                    : 'Attiva lettura automatica a voce'
                }
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors sm:text-sm ${
                  autoReadReplies
                    ? 'border-[#2B4C7E]/35 bg-[#EDF2F8] text-[#2B4C7E]'
                    : 'border-[#E2DACB] bg-[#F6F2EA] text-[#57534E] hover:text-[#292524]'
                }`}
              >
                {autoReadReplies ? (
                  <Volume2 className="h-4 w-4 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4 shrink-0 text-[#78716C]" aria-hidden="true" />
                )}
                <span>{autoReadReplies ? 'Voce sì' : 'Voce no'}</span>
              </button>
            )}

            {showSaveDraftButton && onSaveDraftOnly && !isRecording && (
              <button
                type="button"
                onClick={onSaveDraftOnly}
                disabled={isSubmitting || isTranscribing || !hasText}
                className="inline-flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-xl border border-[#2B4C7E]/40 bg-white px-3 py-1 text-xs font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8] disabled:opacity-45 sm:text-sm"
              >
                <span>{saveDraftLabel}</span>
              </button>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {isRecording ? (
              <>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#8C3B24]/45 bg-white px-3 py-1.5 text-xs font-semibold text-[#8C3B24] hover:bg-[#FAF0EC] sm:text-sm"
                >
                  <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Ferma</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2F6649] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#245039] sm:text-sm"
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Fine e Invia</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  disabled={isSubmitting || isTranscribing}
                  aria-label="Tocca e parla al microfono"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2B4C7E] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[#1E3A63] disabled:opacity-60"
                >
                  {isTranscribing ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="sm:hidden">{isTranscribing ? 'Scrivo...' : 'Parla'}</span>
                  <span className="hidden sm:inline">
                    {isTranscribing ? 'Scrivo...' : 'Tocca e Parla'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSuccessChime();
                    onSubmit();
                  }}
                  disabled={isSubmitting || isTranscribing || !hasText}
                  aria-label={submitLabel}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2F6649] px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#245039] disabled:bg-[#C6BFB3] disabled:text-white"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <>
                      <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{submitLabel}</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
