'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { formatFirebaseAuthErrorItalian } from '@/lib/firebase';
import BrandSpikeMark from './BrandSpikeMark';

interface LoginViewProps {
  isAuthBusy: boolean;
  externalError?: string | null;
  onSignInWithEmail: (identifier: string, password: string) => Promise<void>;
  onRegisterWithEmail: (
    identifier: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  onSendPasswordReset: (identifier: string) => Promise<void>;
  onSignInWithGoogle: () => Promise<void>;
}

export default function LoginView({
  isAuthBusy,
  externalError,
  onSignInWithEmail,
  onRegisterWithEmail,
  onSendPasswordReset,
  onSignInWithGoogle,
}: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const busy = submitting || isAuthBusy;
  const activeError = localError || externalError || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    const cleanId = identifier.trim();
    if (!cleanId) {
      setLocalError('Inserisci il tuo nome utente o indirizzo email.');
      return;
    }
    if (!password) {
      setLocalError('Inserisci la password.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setLocalError('Scegli una password di almeno 6 caratteri.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onSignInWithEmail(cleanId, password);
      } else {
        await onRegisterWithEmail(cleanId, password, displayName.trim());
      }
    } catch (err) {
      setLocalError(formatFirebaseAuthErrorItalian(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setLocalError(null);
    setInfoMessage(null);
    const cleanId = identifier.trim();
    if (!cleanId || !cleanId.includes('@')) {
      setLocalError(
        'Per recuperare la password, scrivi prima il tuo indirizzo email completo nel campo sopra.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSendPasswordReset(cleanId);
      setInfoMessage(
        `Abbiamo inviato le istruzioni per reimpostare la password a ${cleanId}.`
      );
    } catch (err) {
      setLocalError(formatFirebaseAuthErrorItalian(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await onSignInWithGoogle();
    } catch (err) {
      setLocalError(formatFirebaseAuthErrorItalian(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-[#FAF9F5] px-4 py-8 text-[#141413] sm:px-8">
      <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandSpikeMark size={24} className="text-[#CC785C]" />
          <span className="font-serif text-[23px] font-normal tracking-[-0.02em] text-[#141413]">
            Il Mio Libro
          </span>
        </div>
        <span className="hidden text-xs font-medium uppercase tracking-[0.14em] text-[#6C6A64] sm:inline">
          Dalla voce alle pagine stampate
        </span>
      </div>

      <div className="mx-auto my-auto grid w-full max-w-[1040px] grid-cols-1 items-center gap-10 py-8 lg:grid-cols-12">
        {/* Colonna sinistra editoriale */}
        <div className="space-y-5 lg:col-span-6">
          <h1 className="font-serif text-4xl font-normal leading-[1.06] tracking-[-0.028em] text-[#141413] [text-wrap:balance] sm:text-5xl lg:text-[54px]">
            Il tuo libro, raccontato a voce e pronto da stampare.
          </h1>
          <p className="max-w-lg text-[16px] leading-[1.6] text-[#3D3D3A]">
            Parla al microfono o prendi brevi appunti come su un taccuino. L’assistente mette in ordine i ricordi per scopo, scrive i capitoli con le tue parole e prepara copertina e PDF pronti per la stampa.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E6DFD8] bg-[#EFE9DE] p-4">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#6C6A64]">
                Come un taccuino vocale
              </p>
              <p className="mt-1 font-serif text-xl font-normal tracking-[-0.015em] text-[#141413]">
                Parli tu, scriviamo noi
              </p>
            </div>
            <div className="rounded-xl border border-[#252320] bg-[#181715] p-4 text-[#FAF9F5]">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#A09D96]">
                Sempre al sicuro
              </p>
              <p className="mt-1 font-serif text-xl font-normal tracking-[-0.015em] text-[#FAF9F5]">
                Capitoli, Copertina &amp; PDF
              </p>
            </div>
          </div>
        </div>

        {/* Colonna destra: scheda accesso */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-xl border border-[#E6DFD8] bg-white p-6 shadow-[0_2px_16px_rgba(20,20,19,0.04)] sm:p-8">
            <h2 className="font-serif text-[28px] font-normal leading-tight tracking-[-0.02em] text-[#141413]">
              {mode === 'login' ? 'Accedi al tuo libro' : 'Crea il tuo account'}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#6C6A64]">
              {mode === 'login'
                ? 'Inserisci nome utente o email e password per ritrovare capitoli, ricordi e copertina su ogni dispositivo.'
                : 'Registrati per iniziare il tuo libro a voce o da tastiera e salvarlo al sicuro nel cloud.'}
            </p>

            {/* Selettore Accedi / Nuovo autore */}
            <div
              role="tablist"
              aria-label="Modalità di accesso"
              className="mt-5 grid grid-cols-2 border-b border-[#E6DFD8]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  setInfoMessage(null);
                }}
                className={`min-h-[42px] border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  mode === 'login'
                    ? 'border-[#CC785C] text-[#141413]'
                    : 'border-transparent text-[#6C6A64] hover:text-[#141413]'
                }`}
              >
                Accedi
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setLocalError(null);
                  setInfoMessage(null);
                }}
                className={`min-h-[42px] border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                  mode === 'register'
                    ? 'border-[#CC785C] text-[#141413]'
                    : 'border-transparent text-[#6C6A64] hover:text-[#141413]'
                }`}
              >
                Nuovo autore
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="register-name"
                    className="mb-1.5 block text-sm font-medium text-[#141413]"
                  >
                    Nome e Cognome dell’autore
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8B82]"
                      aria-hidden="true"
                    />
                    <input
                      id="register-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Es. Enrico Caputo"
                      disabled={busy}
                      className="min-h-[44px] w-full rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] py-2.5 pl-10 pr-3.5 text-base text-[#141413] placeholder:text-[#8E8B82] focus:border-[#CC785C] focus:bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1.5 block text-sm font-medium text-[#141413]"
                >
                  Nome utente o Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8B82]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="es. enricocaputo oppure nome@email.it"
                    disabled={busy}
                    className="min-h-[44px] w-full rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] py-2.5 pl-10 pr-3.5 text-base text-[#141413] placeholder:text-[#8E8B82] focus:border-[#CC785C] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-[#141413]"
                  >
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => void handleResetPassword()}
                      disabled={busy}
                      className="text-xs font-medium text-[#CC785C] underline-offset-4 hover:text-[#A9583E] hover:underline disabled:opacity-50"
                    >
                      Password dimenticata?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8B82]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Inserisci la tua password"
                    disabled={busy}
                    className="min-h-[44px] w-full rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] py-2.5 pl-10 pr-12 text-base text-[#141413] placeholder:text-[#8E8B82] focus:border-[#CC785C] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                    className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#6C6A64] hover:bg-[#EFE9DE] hover:text-[#141413]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {activeError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#C64545]/30 bg-[#FDF2F2] p-3 text-sm font-medium text-[#A63535]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{activeError}</span>
                </div>
              )}

              {infoMessage && (
                <div className="flex items-start gap-2 rounded-lg border border-[#5DB872]/35 bg-[#F2F8F4] p-3 text-sm font-medium text-[#2E6B46]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#CC785C] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#A9583E] disabled:opacity-60 sm:text-base"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Accesso in corso...</span>
                  </>
                ) : (
                  <span>
                    {mode === 'login'
                      ? 'Accedi con Email e Password'
                      : 'Crea account e inizia'}
                  </span>
                )}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E6DFD8]" />
              <span className="text-xs font-medium uppercase tracking-wider text-[#8E8B82]">
                oppure
              </span>
              <div className="h-px flex-1 bg-[#E6DFD8]" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleClick()}
              disabled={busy}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-[#E6DFD8] bg-[#FAF9F5] px-5 py-2.5 text-sm font-medium text-[#141413] transition-colors hover:bg-[#EFE9DE] disabled:opacity-60 sm:text-[15px]"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Accedi con Google</span>
            </button>

            <div className="mt-4 rounded-xl border border-[#E6DFD8] bg-[#F5F0E8] px-3.5 py-2.5 text-xs leading-relaxed text-[#6C6A64]">
              <strong className="font-medium text-[#141413]">Per scrivere il tuo libro personale</strong>{' '}
              puoi scegliere un nome utente semplice (es. <span className="font-mono text-[#141413]">tinamautone</span> o{' '}
              <span className="font-mono text-[#141413]">luisamautone</span>) nella scheda «Nuovo autore».{' '}
              <strong className="font-medium text-[#141413]">Per scrivere in più persone sullo stesso libro</strong>{' '}
              usate invece «Accedi con Google».
            </div>
          </div>
        </div>
      </div>

      <p className="mx-auto w-full max-w-[1040px] text-center text-xs text-[#8E8B82] sm:text-left">
        Il Mio Libro · I tuoi ricordi restano privati e salvati sul tuo account.
      </p>
    </div>
  );
}
