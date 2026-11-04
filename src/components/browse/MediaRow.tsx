'use client';

import React, { useRef, useState, useEffect } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { motion } from 'framer-motion';
import MediaCard from './MediaCard';
import { useInterfaceSounds } from '../../features/sound';

export interface MediaItem {
  id: string;
  title: string;
  posterUrl: string;
  backdropUrl?: string;
  qualityBadge?: string;
  ambientPalette?: { hex: string; weight: number }[];
  hoverBannerUrl?: string;
  hoverClipUrl?: string;
  hoverTagline?: string;
  logoUrl?: string;
  category?: string;
  releaseYear?: number;
  yearRange?: string;
  rating?: number;
  runtime?: number;
}

interface MediaRowProps {
  title: string;
  items: MediaItem[];
}

export default function MediaRow({ title, items }: MediaRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const { tickScroll } = useInterfaceSounds();

  // Scroll ticker state
  const scrollRaf = useRef(0);
  const isScrolling = useRef(false);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocused = useRef<number | null>(null);

  const checkFocus = () => {
    if (!rowRef.current) return;
    const container = rowRef.current;
    const rect = container.getBoundingClientRect();
    const focusLineX = rect.left + rect.width / 2; // viewport center

    let closestIdx = -1;
    let minDiff = Infinity;

    // We can assume children are the card wrappers
    const children = container.children;
    for (let i = 0; i < children.length; i++) {
      const child = children[i] as HTMLElement;
      const childRect = child.getBoundingClientRect();
      const childCenter = childRect.left + childRect.width / 2;
      const diff = Math.abs(childCenter - focusLineX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }

    if (closestIdx !== -1 && closestIdx !== lastFocused.current) {
      if (lastFocused.current !== null) {
        tickScroll(closestIdx);
      }
      lastFocused.current = closestIdx;
      setFocusedIndex(closestIdx);
    }
  };

  const scrollLoop = () => {
    checkFocus();
    if (isScrolling.current) {
      scrollRaf.current = requestAnimationFrame(scrollLoop);
    }
  };

  const onScroll = () => {
    if (!isScrolling.current) {
      isScrolling.current = true;
      scrollRaf.current = requestAnimationFrame(scrollLoop);
    }
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      isScrolling.current = false;
    }, 150); // stop loop 150ms after last scroll event
  };

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      // If user is already scrolling horizontally (trackpad / shift+wheel), let default handle it
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;

      if (e.deltaY !== 0) {
        const scrollingRight = e.deltaY > 0;
        const canScroll = scrollingRight 
          ? el.scrollLeft < maxScroll - 1 
          : el.scrollLeft > 1;

        if (canScroll) {
          e.preventDefault();
          const delta = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY * 2.2), 350);
          el.scrollBy({ left: delta, behavior: 'auto' });
        }
      }
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });

    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
      isScrolling.current = false;
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    };
  }, []);

  const handleScrollClick = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollTo = direction === 'left' ? scrollLeft - clientWidth : scrollLeft + clientWidth;
      rowRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  return (
    <div className="relative w-full py-6 group">
      <h2 className="text-2xl font-bold text-text px-8 md:px-16 mb-4">{title}</h2>
      
      {/* Row clipping fix: add padding to container to prevent lift clipping */}
      <div className="relative pt-[24px] -mt-[24px]">
        <motion.button 
            whileHover={{ scale: 1.05, backgroundColor: 'rgba(0,0,0,0.9)' }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
            onClick={() => handleScrollClick('left')}
            className="absolute left-0 top-[24px] bottom-[24px] w-16 md:w-24 bg-black/70 hover:bg-black/90 text-white z-20 flex items-center justify-center opacity-100 transition-colors backdrop-blur-md border-r border-y border-white/10 !rounded-none shadow-[8px_0_20px_rgba(0,0,0,0.8)] cursor-pointer"
            style={{ borderRadius: 0 }}
          >
            <ChevronLeftIcon className="w-12 h-12" />
          </motion.button>
        
        <div 
          ref={rowRef}
          onScroll={onScroll}
          className="flex space-x-4 overflow-x-auto hide-scrollbar px-8 md:px-16 scroll-smooth snap-x snap-mandatory pb-[24px] -mb-[24px]"
        >
          {items.map((item, index) => (
             <div key={item.id} className="snap-center shrink-0">
               <MediaCard 
                 id={item.id}
                 title={item.title}
                 posterUrl={item.posterUrl}
                 backdropUrl={item.backdropUrl}
                 qualityBadge={item.qualityBadge}
                 ambientPalette={item.ambientPalette}
                 hoverBannerUrl={item.hoverBannerUrl}
                 hoverClipUrl={item.hoverClipUrl}
                 hoverTagline={item.hoverTagline}
                 logoUrl={item.logoUrl}
                 metadata={{
                   category: item.category,
                   year: item.releaseYear,
                   yearRange: item.yearRange,
                   rating: item.rating,
                   runtime: item.runtime
                 }}
                 index={index}
                 rowFocused={focusedIndex === index}
               />
             </div>
          ))}
        </div>

        <motion.button 
            whileHover={{ scale: 1.05, backgroundColor: 'rgba(0,0,0,0.9)' }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
            onClick={() => handleScrollClick('right')}
            className="absolute right-0 top-[24px] bottom-[24px] w-16 md:w-24 bg-black/70 hover:bg-black/90 text-white z-20 flex items-center justify-center opacity-100 transition-colors backdrop-blur-md border-l border-y border-white/10 !rounded-none shadow-[-8px_0_20px_rgba(0,0,0,0.8)] cursor-pointer"
            style={{ borderRadius: 0 }}
          >
            <ChevronRightIcon className="w-12 h-12" />
          </motion.button>
      </div>
    </div>
  );
}
