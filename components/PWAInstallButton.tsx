'use client';

import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export default function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (!isInstallable && !isIOS && variant === 'compact') {
    return null;
  }

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#2B4C7E]/35 bg-[#EDF2F8] px-4 py-2.5 text-sm font-semibold text-[#2B4C7E] hover:bg-[#E2EAF4] sm:w-auto"
        >
          <Smartphone className="h-5 w-5 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
          <span>Metti l&apos;icona sullo schermo del telefono</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleAction()}
          aria-label="Installa l'app sul telefono"
          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#D8CFC0] bg-[#FCFBF7] px-2.5 py-1 text-xs font-semibold text-[#2B4C7E] hover:bg-[#EDF2F8]"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Installa app</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2DACB] bg-[#FCFBF7] p-5 text-[#292524] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2
                id="pwa-install-guide-title"
                className="font-serif text-xl font-semibold text-[#292524]"
              >
                Metti «Il Mio Libro» sul telefono
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Chiudi guida installazione"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E2DACB] bg-white text-[#292524]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              Così avrai un&apos;icona sempre pronta, senza dover cercare indirizzi internet:
            </p>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#292524]">
                <li className="flex items-start gap-2.5 rounded-xl border border-[#E2DACB] bg-white p-3">
                  <Share className="mt-0.5 h-5 w-5 shrink-0 text-[#2B4C7E]" aria-hidden="true" />
                  <span>
                    <strong>1.</strong> Tocca il pulsante <strong>Condividi</strong> (il quadrato con la freccia in su in basso su Safari).
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-[#E2DACB] bg-white p-3">
                  <PlusSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#2F6649]" aria-hidden="true" />
                  <span>
                    <strong>2.</strong> Scorri in basso e tocca <strong>Aggiungi alla schermata Home</strong>, poi <strong>Aggiungi</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#292524]">
                <li className="rounded-xl border border-[#E2DACB] bg-white p-3">
                  <strong>1.</strong> Apri il menu del browser (i tre puntini in alto a destra).
                </li>
                <li className="rounded-xl border border-[#E2DACB] bg-white p-3">
                  <strong>2.</strong> Tocca <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#2B4C7E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E3A63]"
            >
              Ho capito, chiudi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
