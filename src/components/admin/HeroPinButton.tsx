'use client';

import React, { useState } from 'react';
import { Pin, PinOff, Sparkles, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface HeroPinButtonProps {
  mediaId: string;
  mediaTitle: string;
  isPinned: boolean;
  isGloballyEnabled?: boolean;
}

export default function HeroPinButton({
  mediaId,
  mediaTitle,
  isPinned: initialPinned,
  isGloballyEnabled = true,
}: HeroPinButtonProps) {
  const [isPinned, setIsPinned] = useState(initialPinned);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setIsLoading(true);
    try {
      if (isPinned) {
        // Unpin
        const res = await fetch('/api/admin/hero-banner', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'UNPIN' }),
        });
        if (res.ok) {
          setIsPinned(false);
          router.refresh();
        }
      } else {
        // Pin
        const res = await fetch('/api/admin/hero-banner', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'PIN', mediaId }),
        });
        if (res.ok) {
          setIsPinned(true);
          router.refresh();
        }
      }
    } catch (err) {
      console.error('Failed to toggle hero pin:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (isPinned) {
    return (
      <button
        onClick={handleToggle}
        disabled={isLoading}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-400/10 text-amber-300 border border-amber-400/20 hover:bg-amber-400/20 transition-all active:scale-95 disabled:opacity-50"
        title={`Hero Banner is currently pinned to "${mediaTitle}". Click to unpin and return to auto-select.`}
      >
        {isLoading ? (
          <Loader2 size={12} className="animate-spin" />
        ) : (
          <Pin size={12} className="fill-amber-300" />
        )}
        <span>Hero</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleToggle}
      disabled={isLoading}
      className="p-2 hover:bg-white/10 rounded-xl text-white/30 hover:text-white transition-all active:scale-95 disabled:opacity-50"
      title={`Set "${mediaTitle}" as the Hero Banner title.`}
    >
      {isLoading ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Pin size={15} />
      )}
    </button>
  );
}
