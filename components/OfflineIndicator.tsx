'use client';

import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[66px] left-3 right-3 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-[#8C3B24]/35 bg-[#FAF0EC] px-3.5 py-2.5 text-xs font-semibold text-[#8C3B24] shadow-md md:bottom-4 md:left-4 md:right-auto md:text-sm"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Sei senza internet: i tuoi testi salvati restano al sicuro qui.</span>
    </div>
  );
}
