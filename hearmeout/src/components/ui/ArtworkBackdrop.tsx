'use client';

import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { blurStyle, useImageColor } from '@/lib/imageColor';
import { artworkChrome } from '@/lib/artworkColor';

export function ArtworkBackdrop({ image }: { image?: string | null }) {
  const color = useImageColor(image);
  const shell = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.rd[data-view]');
  useLayoutEffect(() => {
    shell?.style.setProperty('--art54-chrome', artworkChrome(color));
    return () => { shell?.style.removeProperty('--art54-chrome'); };
  }, [color, shell]);
  useLayoutEffect(() => {
    if (!shell) return;
    // Keep the artwork continuous until content can pass beneath the sticky header.
    const sync = () => shell.toggleAttribute('data-art-top', window.scrollY <= 0);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => {
      window.removeEventListener('scroll', sync);
      shell.removeAttribute('data-art-top');
    };
  }, [shell]);
  return shell ? createPortal(
    <div className="abg17 artwork53" style={blurStyle(image, 320)} aria-hidden="true" />, shell,
  ) : null;
}
