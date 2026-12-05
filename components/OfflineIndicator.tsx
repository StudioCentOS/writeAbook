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
      className="fixed bottom-[76px] left-3 right-3 z-50 mx-auto flex max-w-md items-center gap-2.5 rounded-2xl border-2 border-[#9A3412] bg-[#FFF7ED] px-4 py-3 text-[15px] font-bold text-[#7C2D12] shadow-lg md:bottom-4 md:left-4 md:right-auto"
    >
      <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>Sei senza internet: i tuoi testi salvati restano al sicuro qui.</span>
    </div>
  );
}
