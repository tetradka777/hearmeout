'use client';

import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { blurStyle, useImageColor } from '@/lib/imageColor';
import { artworkChrome } from '@/lib/artworkColor';

export function ArtworkBackdrop({ image }: { image?: string | null }) {
  const color = useImageColor(image);
  const shell = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.rd[data-view]');
  useLayoutEffect(() => {
    const theme = document.createElement('meta');
    theme.name = 'theme-color';
    theme.content = artworkChrome(color);
    shell?.style.setProperty('--art54-chrome', theme.content);
    document.head.prepend(theme);
    return () => { theme.remove(); shell?.style.removeProperty('--art54-chrome'); };
  }, [color, shell]);
  return shell ? createPortal(
    <div className="abg17 artwork53" style={blurStyle(image, 320)} aria-hidden="true" />, shell,
  ) : null;
}
