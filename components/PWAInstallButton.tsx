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
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#767066] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#141413] hover:border-[#7E3A1B] sm:w-auto"
        >
          <Smartphone className="h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          <span>Metti l&apos;icona sullo schermo del telefono</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleAction()}
          aria-label="Installa l'app sul telefono"
          className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#767066] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFE9DE]"
        >
          <Download className="h-3.5 w-3.5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
          <span>Installa app</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#767066] bg-[#FAF9F5] p-5 text-[#141413] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2
                id="pwa-install-guide-title"
                className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#141413]"
              >
                Metti «Il Mio Libro» sul telefono
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Chiudi guida installazione"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#767066] bg-[#FFFFFF] text-[#141413]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#4E4B45]">
              Così avrai un&apos;icona sempre pronta, senza dover cercare indirizzi internet:
            </p>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#141413]">
                <li className="flex items-start gap-2.5 rounded-xl border border-[#767066] bg-[#FFFFFF] p-3">
                  <Share className="mt-0.5 h-5 w-5 shrink-0 text-[#7E3A1B]" aria-hidden="true" />
                  <span>
                    <strong>1.</strong> Tocca il pulsante <strong>Condividi</strong> (il quadrato con la freccia in su in basso su Safari).
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-[#767066] bg-[#FFFFFF] p-3">
                  <PlusSquare className="mt-0.5 h-5 w-5 shrink-0 text-[#1F5130]" aria-hidden="true" />
                  <span>
                    <strong>2.</strong> Scorri in basso e tocca <strong>Aggiungi alla schermata Home</strong>, poi <strong>Aggiungi</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#141413]">
                <li className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-3">
                  <strong>1.</strong> Apri il menu del browser (i tre puntini in alto a destra).
                </li>
                <li className="rounded-xl border border-[#767066] bg-[#FFFFFF] p-3">
                  <strong>2.</strong> Tocca <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#7E3A1B] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8A431F]"
            >
              Ho capito, chiudi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
