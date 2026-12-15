import React from 'react';

interface BrandSpikeMarkProps {
  className?: string;
  size?: number;
}

/**
 * Emblema editoriale a libro aperto con segnalibro e onda vocale discreta.
 * Mantiene il nome di export storico per compatibilità interna.
 */
export default function BrandSpikeMark({
  className = 'text-[#7E3A1B]',
  size = 20,
}: BrandSpikeMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Pagina sinistra e destra del libro aperto */}
      <path
        d="M3 5.5C3 4.67 3.67 4 4.5 4H9.4C10.84 4 12 5.16 12 6.6V19.2C11.15 18.45 10.04 18 8.85 18H4.5C3.67 18 3 17.33 3 16.5V5.5Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path
        d="M21 5.5C21 4.67 20.33 4 19.5 4H14.6C13.16 4 12 5.16 12 6.6V19.2C12.85 18.45 13.96 18 15.15 18H19.5C20.33 18 21 17.33 21 16.5V5.5Z"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      {/* Righe di scrittura sulla pagina sinistra */}
      <path
        d="M5.75 8.2H9.25M5.75 11.2H8.5M5.75 14.2H9.1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.6"
      />
      {/* Segnalibro / penna sulla pagina destra */}
      <path
        d="M15.2 4V11.2L16.75 9.8L18.3 11.2V4"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
    </svg>
  );
}
