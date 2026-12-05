'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Loader2 } from 'lucide-react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceTextareaProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit: () => void;
  submitLabel: string;
  isSubmitting?: boolean;
  helperText?: string;
  rows?: number;
  secondaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
}

export default function VoiceTextarea({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
  submitLabel,
  isSubmitting = false,
  helperText,
  rows = 4,
  secondaryAction,
}: VoiceTextareaProps) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignora errori di chiusura
        }
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignora
      }
    }
    setIsListening(false);
    setInterimText('');
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
      return;
    }

    setVoiceNotice(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setVoiceNotice(
        'Questo browser non supporta la dettatura vocale automatica. Puoi scrivere tranquillamente con la tastiera o usare il microfono del tuo telefono o tablet.'
      );
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'it-IT';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalChunk += transcript + ' ';
          } else {
            interimChunk += transcript;
          }
        }

        if (finalChunk.trim()) {
          const current = valueRef.current.trim();
          const separator = current.length > 0 ? ' ' : '';
          onChange(current + separator + finalChunk.trim());
        }
        setInterimText(interimChunk);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNotice(
            'Il browser non ha il permesso di usare il microfono. Puoi consentirlo dalle impostazioni del sito oppure scrivere qui sotto.'
          );
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceNotice(
            'La dettatura si è interrotta. Puoi riprovare tra un attimo o continuare scrivendo.'
          );
        }
        setIsListening(false);
        setInterimText('');
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setVoiceNotice(
        'Non è stato possibile avviare il microfono in questo momento. Puoi scrivere normalmente nella casella qui sopra.'
      );
      setIsListening(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && value.trim() && !isSubmitting) {
      e.preventDefault();
      if (isListening) stopListening();
      onSubmit();
    }
  };

  const handleSendClick = () => {
    if (isListening) stopListening();
    onSubmit();
  };

  return (
    <div className="rounded-xl border border-[#D6CEBE] bg-white p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-base font-semibold text-[#1C1917]">
          {label}
        </label>
        {helperText && (
          <span className="text-sm text-[#57534E]">{helperText}</span>
        )}
      </div>

      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={isSubmitting}
        className="w-full resize-y rounded-lg border border-[#E5DEC9] bg-[#FAF8F4] px-4 py-3 text-base leading-relaxed text-[#1C1917] placeholder:text-[#78716C] focus:border-[#1E3A8A] focus:bg-white"
      />

      {isListening && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 rounded-lg border border-[#1E3A8A]/25 bg-[#EEF2FF] px-3 py-2 text-sm text-[#1E3A8A]"
        >
          <span className="font-semibold">Microfono attivo:</span> parla con calma in italiano.
          {interimText ? ` Sto ascoltando: "${interimText}"` : ''}
        </div>
      )}

      {voiceNotice && (
        <p role="alert" className="mt-2 text-sm text-[#9A3412]">
          {voiceNotice}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggleListening}
          disabled={isSubmitting}
          aria-pressed={isListening}
          className={`inline-flex min-h-[48px] items-center gap-2 rounded-lg border px-4 py-2.5 text-base font-medium whitespace-nowrap shrink-0 transition-colors ${
            isListening
              ? 'border-[#9A3412] bg-[#FEF2F2] text-[#9A3412] hover:bg-[#FEE2E2]'
              : 'border-[#D6CEBE] bg-[#F3EFE6] text-[#1C1917] hover:bg-[#E7E0D2]'
          }`}
        >
          {isListening ? (
            <>
              <MicOff className="h-5 w-5" aria-hidden="true" />
              <span>Ferma microfono</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <span>Parla al microfono</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled || isSubmitting}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[#D6CEBE] bg-white px-5 py-2.5 text-base font-medium text-[#1C1917] whitespace-nowrap shrink-0 transition-colors hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>{secondaryAction.label}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSendClick}
            disabled={isSubmitting || !value.trim()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-2.5 text-base font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#172E6E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Attendi un attimo...</span>
              </>
            ) : (
              <>
                <Send className="h-5 w-5" aria-hidden="true" />
                <span>{submitLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
