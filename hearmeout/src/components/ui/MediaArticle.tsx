'use client';

import type { ReactNode } from 'react';
import { useMediaSurface } from '@/lib/imageColor';
import { useNearViewport } from '@/lib/useNearViewport';

export function MediaArticle({ cover, className, children }: { cover?: string | null; className: string; children: ReactNode }) {
  const [ref, near] = useNearViewport<HTMLElement>();
  const { style, pending } = useMediaSurface(near ? cover : null, 300);
  return <article ref={ref} className={`tile t-material58 material60dark material60blur ${className}`} style={style} data-material-pending={pending || undefined}>{children}</article>;
}
