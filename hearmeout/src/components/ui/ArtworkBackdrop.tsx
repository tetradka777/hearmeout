'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { blurStyle, useImageColor } from '@/lib/imageColor';

export function ArtworkBackdrop({ image }: { image?: string | null }) {
  const color = useImageColor(image);
  useEffect(() => {
    const theme = document.createElement('meta');
    theme.name = 'theme-color';
    const hue = color?.match(/^hsl\((\d+) /)?.[1];
    theme.content = hue ? 'hsl(' + hue + ' 22% 13%)' : '#191817';
    document.head.prepend(theme);
    return () => theme.remove();
  }, [color]);

  const shell = typeof document === 'undefined' ? null : document.querySelector('.rd[data-view]');
  return shell ? createPortal(
    <div className="abg17 artwork53" style={blurStyle(image, 320)} aria-hidden="true" />, shell,
  ) : null;
}
