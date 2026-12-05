'use client';

let sharedAudioCtx: AudioContext | null = null;
let activeBrowserSpeechToken = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {
      // Ignora su browser che bloccano audio fuori da gesture
    });
  }
  return sharedAudioCtx;
}

function playToneSequence(notes: Array<{ freq: number; duration: number; delay: number; gain: number }>) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.delay);

      gainNode.gain.setValueAtTime(0.0001, now + note.delay);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, now + note.delay + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.duration + 0.02);
    }
  } catch {
    // Segnale audio opzionale: non deve mai bloccare la registrazione
  }
}

export function playMicStartChime(): void {
  playToneSequence([
    { freq: 523.25, duration: 0.11, delay: 0, gain: 0.08 },
    { freq: 659.25, duration: 0.15, delay: 0.1, gain: 0.08 },
  ]);
}

export function playMicStopChime(): void {
  playToneSequence([
    { freq: 587.33, duration: 0.1, delay: 0, gain: 0.07 },
    { freq: 440.0, duration: 0.16, delay: 0.09, gain: 0.07 },
  ]);
}

export function playSuccessChime(): void {
  playToneSequence([
    { freq: 523.25, duration: 0.1, delay: 0, gain: 0.06 },
    { freq: 659.25, duration: 0.1, delay: 0.08, gain: 0.06 },
    { freq: 783.99, duration: 0.18, delay: 0.16, gain: 0.06 },
  ]);
}

export function stripSpeechTags(raw: string): string {
  return raw
    .replace(/\[DA CHIEDERE[^\]]*\]/gi, ' — dettaglio da chiedere all’autore — ')
    .replace(/\[DA CHIARIRE[^\]]*\]/gi, ' — dettaglio da chiarire con l’autore — ')
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSpeechChunks(raw: string, maxChunkLen = 2200): string[] {
  const cleaned = stripSpeechTags(raw);
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (current.length + sentence.length + 1 <= maxChunkLen) {
      current = current ? `${current} ${sentence}` : sentence;
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxChunkLen) {
        current = sentence;
      } else {
        for (let i = 0; i < sentence.length; i += maxChunkLen) {
          chunks.push(sentence.slice(i, i + maxChunkLen));
        }
        current = '';
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function stopBrowserSpeech(): void {
  activeBrowserSpeechToken += 1;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignora
  }
}

export function speakWithBrowserFallback(
  rawText: string,
  options?: {
    rate?: number;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const chunks = splitSpeechChunks(rawText, 240);
  if (chunks.length === 0) return false;

  stopBrowserSpeech();
  const token = activeBrowserSpeechToken;

  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const italianVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('it')) ?? null;

    let index = 0;
    const speakNext = () => {
      if (token !== activeBrowserSpeechToken) return;
      if (index >= chunks.length) {
        options?.onEnd?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = 'it-IT';
      utterance.rate = options?.rate ?? 0.94;
      utterance.pitch = 1;
      if (italianVoice) {
        utterance.voice = italianVoice;
      }
      utterance.onend = () => {
        if (token !== activeBrowserSpeechToken) return;
        index += 1;
        speakNext();
      };
      utterance.onerror = () => {
        if (token !== activeBrowserSpeechToken) return;
        options?.onError?.();
      };
      synth.speak(utterance);
    };

    speakNext();
    return true;
  } catch {
    return false;
  }
}
