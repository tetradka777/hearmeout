'use client';

import { useEffect, useState } from 'react';
import { fetchDeezerArtistPhoto } from './deezer';

export function useDeezerArtistPhoto(name: string | null) {
  const [result, setResult] = useState<{ name: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!name) return;
    let cancelled = false;
    fetchDeezerArtistPhoto(name).then((u) => { if (!cancelled) setResult({ name, url: u }); });
    return () => { cancelled = true; };
  }, [name]);
  return result?.name === name ? result.url : null;
}

// Scrollbars are hidden site-wide, so a mouse wheel over a horizontal row
// scrolls the row sideways (until its end, then the page scrolls as usual).
export function useWheelRows() {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const row = (e.target as Element | null)?.closest?.('.hrow, .stabs');
      if (!(row instanceof HTMLElement) || row.scrollWidth <= row.clientWidth) return;
      // A circular shelf has no end at which vertical wheel scrolling can
      // escape. Keep the page wheel native; sideways gestures still loop.
      if (row.classList.contains('loop39')) return;
      const max = row.scrollWidth - row.clientWidth;
      if ((e.deltaY < 0 && row.scrollLeft <= 0) || (e.deltaY > 0 && row.scrollLeft >= max - 1)) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY;
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);
}
