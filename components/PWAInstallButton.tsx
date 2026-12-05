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
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#1E3A8A] bg-[#EEF2FF] px-5 py-3 text-[17px] font-bold text-[#172554] hover:bg-[#E0E7FF] sm:w-auto"
        >
          <Smartphone className="h-6 w-6 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <span>Metti l&apos;icona sullo schermo del telefono</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleAction()}
          aria-label="Installa l'app sul telefono"
          className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border-2 border-[#1E3A8A] bg-[#EEF2FF] px-3 py-1.5 text-[14px] font-bold text-[#172554] hover:bg-[#E0E7FF]"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Installa app</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-[#D6CEBE] bg-[#FAF8F4] p-6 text-[#111827]">
            <div className="flex items-start justify-between gap-3">
              <h2
                id="pwa-install-guide-title"
                className="font-serif text-2xl font-bold text-[#111827]"
              >
                Metti «Il Mio Libro» sul telefono
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Chiudi guida installazione"
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#D6CEBE] bg-white text-[#111827]"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-[17px] leading-relaxed text-[#374151]">
              Così avrai un&apos;icona grande sempre pronta, senza dover cercare indirizzi internet:
            </p>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-[17px] leading-relaxed text-[#111827]">
                <li className="flex items-start gap-3 rounded-2xl border border-[#D6CEBE] bg-white p-3.5">
                  <Share className="mt-0.5 h-6 w-6 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                  <span>
                    <strong>1.</strong> Tocca il pulsante <strong>Condividi</strong> (il quadrato con la freccia in su in basso su Safari).
                  </span>
                </li>
                <li className="flex items-start gap-3 rounded-2xl border border-[#D6CEBE] bg-white p-3.5">
                  <PlusSquare className="mt-0.5 h-6 w-6 shrink-0 text-[#14532D]" aria-hidden="true" />
                  <span>
                    <strong>2.</strong> Scorri in basso e tocca <strong>Aggiungi alla schermata Home</strong>, poi <strong>Aggiungi</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-[17px] leading-relaxed text-[#111827]">
                <li className="rounded-2xl border border-[#D6CEBE] bg-white p-3.5">
                  <strong>1.</strong> Apri il menu del browser (i tre puntini in alto a destra).
                </li>
                <li className="rounded-2xl border border-[#D6CEBE] bg-white p-3.5">
                  <strong>2.</strong> Tocca <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[52px] w-full rounded-2xl bg-[#1E3A8A] px-5 py-3 text-[17px] font-bold text-white"
            >
              Ho capito, chiudi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
