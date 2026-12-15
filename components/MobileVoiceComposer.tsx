'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fetchWithFirebaseIdToken } from '@/lib/firebase';
import {
  ArrowUp,
  Check,
  Loader2,
  Mic,
  Radio,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  handsFreeMode?: boolean;
  onToggleHandsFree?: () => void;
  handsFreeListeningTrigger?: number;
  isAssistantSpeaking?: boolean;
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
  placeholder = 'Racconta la tua storia, un ricordo o fai una domanda...',
  submitLabel = 'Invia',
  autoReadReplies,
  onToggleAutoRead,
  showSaveDraftButton = false,
  onSaveDraftOnly,
  saveDraftLabel = 'Salva subito',
  handsFreeMode = false,
  onToggleHandsFree,
  handsFreeListeningTrigger = 0,
  isAssistantSpeaking = false,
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
  const vadTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onSubmitRef = useRef(onSubmit);
  const pendingAutoSubmitRef = useRef(false);
  const handsFreeRef = useRef(handsFreeMode);

  useEffect(() => {
    handsFreeRef.current = handsFreeMode;
  }, [handsFreeMode]);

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

  const lastHandsFreeTickRef = useRef(0);
  const startRecordingRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (
      handsFreeMode &&
      handsFreeListeningTrigger > 0 &&
      handsFreeListeningTrigger !== lastHandsFreeTickRef.current &&
      !isRecording &&
      !isTranscribing &&
      !isSubmitting &&
      !isAssistantSpeaking
    ) {
      lastHandsFreeTickRef.current = handsFreeListeningTrigger;
      const timer = window.setTimeout(() => {
        startRecordingRef.current();
      }, 320);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [
    handsFreeMode,
    handsFreeListeningTrigger,
    isRecording,
    isTranscribing,
    isSubmitting,
    isAssistantSpeaking,
  ]);

  const stopVadMonitor = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignora
      }
      audioCtxRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    stopVadMonitor();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, [stopVadMonitor]);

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
  }, [stopStreamTracks]);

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
      const res = await fetchWithFirebaseIdToken('/api/transcribe', {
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
    stopVadMonitor();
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

  const startHandsFreeVad = (stream: MediaStream) => {
    if (!handsFreeRef.current || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.fftSize);

      let hasSpoken = false;
      let speechFrames = 0;
      let silenceMs = 0;
      let idleMs = 0;
      const tickMs = 150;

      vadTimerRef.current = window.setInterval(() => {
        if (!handsFreeRef.current) {
          stopVadMonitor();
          return;
        }
        analyser.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          const norm = (dataArray[i] - 128) / 128;
          sumSquares += norm * norm;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);

        if (rms > 0.018) {
          speechFrames += 1;
          if (speechFrames >= 2) {
            hasSpoken = true;
          }
          silenceMs = 0;
        } else if (hasSpoken) {
          silenceMs += tickMs;
          if (silenceMs >= 2300) {
            stopRecording(true);
          }
        } else {
          idleMs += tickMs;
          if (idleMs >= 14000) {
            stopRecording(false);
          }
        }
      }, tickMs);
    } catch {
      // Se AudioContext fallisce, resta comunque disponibile il pulsante manuale
    }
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
      startHandsFreeVad(stream);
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

  useEffect(() => {
    startRecordingRef.current = () => {
      void startRecording();
    };
  });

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
    <div className="space-y-2">
      {voiceError && (
        <p
          role="alert"
          className={`rounded-lg border border-[#8F2D2D]/30 bg-[#FDF2F2] px-3 py-2 font-medium text-[#8F2D2D] ${
            largeTextMode ? 'text-[15px]' : 'text-xs sm:text-sm'
          }`}
        >
          {voiceError}
        </p>
      )}

      {/* Compositore stile Claude.ai: superficie chiara rialzata, bordi hairline e azione corallo */}
      <div
        className={`rounded-2xl border bg-white px-4 py-3 shadow-[0_2px_12px_rgba(20,20,19,0.04)] transition-all ${
          isRecording
            ? 'border-[#7E3A1B] ring-[3px] ring-[#7E3A1B]/15'
            : 'border-[#767066] focus-within:border-[#7E3A1B] focus-within:ring-[3px] focus-within:ring-[#7E3A1B]/15'
        }`}
      >
        {isRecording && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#FAF2EE] px-3 py-1.5 text-[#6E3418]">
            <div className="flex items-center gap-2">
              <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium sm:text-sm">
                {handsFreeMode
                  ? 'Ora tocca a te, parla pure (invio automatico dopo una breve pausa)...'
                  : 'Ti ascolto... Parla con calma'}
              </span>
            </div>
            <span className="font-mono text-xs font-medium tabular-nums sm:text-sm">
              {formatDuration(recordSeconds)}
            </span>
          </div>
        )}

        {handsFreeMode && isAssistantSpeaking && !isRecording && (
          <div className="mb-2.5 flex items-center gap-2 rounded-lg bg-[#EFE9DE] px-3 py-1.5 text-xs font-medium text-[#141413] sm:text-sm">
            <Volume2 className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
            <span>Sto leggendo la risposta... appena finisco apro il microfono per te.</span>
          </div>
        )}

        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <textarea
          id={id}
          rows={3}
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
          className={`w-full resize-none bg-transparent py-0.5 leading-[1.6] text-[#141413] placeholder:text-[#4E4B45] focus:outline-none ${
            largeTextMode ? 'text-[17px] sm:text-[18px]' : 'text-[15px] sm:text-[16px]'
          }`}
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#767066] pt-2.5">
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
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1 text-xs font-medium transition-colors sm:text-[13px] ${
                  autoReadReplies
                    ? 'border-[#7E3A1B]/40 bg-[#FAF2EE] text-[#6E3418]'
                    : 'border-[#767066] bg-[#FAF9F5] text-[#4E4B45] hover:text-[#141413]'
                }`}
              >
                {autoReadReplies ? (
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#4E4B45]" aria-hidden="true" />
                )}
                <span>{autoReadReplies ? 'Legge a voce: Sì' : 'Legge a voce: No'}</span>
              </button>
            )}

            {onToggleHandsFree && !isRecording && (
              <button
                type="button"
                onClick={onToggleHandsFree}
                aria-pressed={handsFreeMode}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-1 text-xs font-medium transition-colors sm:text-[13px] ${
                  handsFreeMode
                    ? 'border-[#7E3A1B] bg-[#7E3A1B] text-white'
                    : 'border-[#767066] bg-[#FAF9F5] text-[#4E4B45] hover:text-[#141413]'
                }`}
              >
                <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{handsFreeMode ? 'Mani libere: Sì' : 'Mani libere'}</span>
              </button>
            )}

            {showSaveDraftButton && onSaveDraftOnly && !isRecording && (
              <button
                type="button"
                onClick={onSaveDraftOnly}
                disabled={isSubmitting || isTranscribing || !hasText}
                className="inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#767066] bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE] disabled:opacity-45 sm:text-[13px]"
              >
                <span>{saveDraftLabel}</span>
              </button>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {isRecording ? (
              <>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#8F2D2D]/40 bg-[#FAF9F5] px-3.5 py-1.5 text-sm font-medium text-[#8F2D2D] hover:bg-[#FDF2F2]"
                >
                  <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Ferma</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7E3A1B] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#6E3418]"
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Fine! Invia</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  disabled={isSubmitting || isTranscribing}
                  aria-label="Tocca e parla al microfono"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#767066] bg-[#EFE9DE] px-4 py-2 text-sm font-semibold text-[#141413] transition-colors hover:border-[#7E3A1B] hover:bg-[#E8E0D2] disabled:opacity-55"
                >
                  {isTranscribing ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  )}
                  <span className="sm:hidden">{isTranscribing ? 'Scrivo...' : 'Parla'}</span>
                  <span className="hidden sm:inline">
                    {isTranscribing ? 'Scrivo le parole...' : 'Tocca e Parla'}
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
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#7E3A1B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#6E3418] disabled:bg-[#E6DFD8] disabled:text-[#4E4B45]"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <>
                      <span>{submitLabel}</span>
                      <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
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
