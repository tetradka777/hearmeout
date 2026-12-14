'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { sizedImage } from './imageSize';
import { artworkBlurMaterial, artworkBlurSecondary, artworkCaptionTone, artworkMaterial, editorialArtworkMaterial, editorialBlurMaterial, extractArtworkColors } from './artworkColor';
import { createArtworkColorCache } from './artworkColorCache';

// Colours already worked out, kept in the browser (by picture, so it's the
// same for every account): a cover's colour no longer costs a download on
// the next visit. Only real answers are kept, the newest STORE_MAX.
const STORE_KEY = 'hmo-img-colors-v3';
const STORE_MAX = 800;
type ImageColors = NonNullable<ReturnType<typeof extractArtworkColors>>;
let stored: Map<string, ImageColors> | null = null;
let legacyStored: Map<string, string> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function storedColors(): Map<string, ImageColors> {
  if (stored) return stored;
  stored = new Map();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) for (const [k, v] of JSON.parse(raw) as [string, ImageColors][]) {
      if (v && [v.source, v.legacy, v.surface].every(hex => /^#[0-9a-f]{6}$/.test(hex))) stored.set(k, v);
    }
  } catch { /* no storage */ }
  return stored;
}

function legacyColor(src: string): string | undefined {
  // Screens outside the pilot can still use their cached V2 surface.
  if (!legacyStored) {
    legacyStored = new Map();
    try {
      const raw = localStorage.getItem('hmo-img-colors-v2');
      if (raw) for (const [key, color] of JSON.parse(raw) as [string, string][]) {
        if (/^#[0-9a-f]{6}$/.test(color)) legacyStored.set(key, color);
      }
    } catch { /* no storage */ }
  }
  return legacyStored.get(src);
}
function remember(key: string, color: ImageColors): void {
  const m = storedColors();
  m.delete(key);
  m.set(key, color);
  while (m.size > STORE_MAX) m.delete(m.keys().next().value!);
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { localStorage.setItem(STORE_KEY, JSON.stringify([...m])); } catch { /* full or blocked */ }
  }, 2000);
}

function sampleImage(img: HTMLImageElement): ImageColors | null {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(img, 0, 0, 24, 24);
  return extractArtworkColors(context.getImageData(0, 0, 24, 24).data);
}
const loadColor = createArtworkColorCache<ImageColors>(src => new Promise(resolve => {
  const known = storedColors().get(src);
  if (known) { resolve(known); return; }
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';
  const finish = (color: ImageColors | null) => {
    clearTimeout(timer);
    image.onload = null;
    image.onerror = null;
    if (color) remember(src, color);
    resolve(color);
  };
  const timer = setTimeout(() => { finish(null); image.removeAttribute('src'); }, 8000);
  image.onload = () => {
    let color: ImageColors | null = null;
    try { color = sampleImage(image); } catch { /* unreadable */ }
    finish(color);
  };
  image.onerror = () => finish(null);
  image.src = src;
}));

export async function imageColor(url: string): Promise<string | null> {
  const src = sizedImage(url, 24) ?? url;
  return storedColors().get(src)?.legacy ?? legacyColor(src) ?? (await loadColor(src))?.legacy ?? null;
}
// One picture's colour (null until known, or when it can't be read).
export function useImageColor(url: string | null | undefined): string | null {
  const [color, setColor] = useState<{ url: string; c: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    imageColor(url).then((c) => { if (live) setColor({ url, c }); });
    return () => { live = false; };
  }, [url]);
  return url && color?.url === url ? color.c : null;
}

// Make one choice for this presentation of the image. Keep the neutral
// material on a slow/failed request; late results still warm the shared cache.
export function useImageMaterial(url: string | null | undefined, enabled = true, treatment?: 'blur' | 'photo' | 'editorial-blur' | 'editorial-solid') {
  const src = url ? sizedImage(url, 24) ?? url : null;
  const [result, setResult] = useState<{ src: string; color: ImageColors | null }>();
  useEffect(() => {
    if (!src || !enabled) return;
    let waiting = true;
    const settle = (color: ImageColors | null) => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(deadline);
      setResult({ src, color });
    };
    const deadline = setTimeout(() => settle(null), 360);
    void loadColor(src).then(settle);
    return () => { waiting = false; clearTimeout(deadline); };
  }, [src, enabled]);
  const color = result?.src === src ? result.color : null;
  const blurred = color && (treatment === 'blur' || treatment === 'editorial-blur')
    ? treatment === 'editorial-blur' ? editorialBlurMaterial(color.source) : artworkBlurMaterial(color.surface)
    : null;
  const material = blurred ?? (color ? treatment === 'editorial-solid' ? editorialArtworkMaterial(color.source) : artworkMaterial(color.surface) : null);
  const style = material && color ? ({
    '--material-bg': material.surface,
    '--material-ink': material.text,
    '--material-muted': material.secondary,
    '--material-inset': material.inset,
    '--material-action': material.darkText ? 'var(--material-dark)' : 'var(--material-dark-ink)',
    '--material-action-ink': material.darkText ? 'var(--material-dark-ink)' : 'var(--material-dark)',
    ...(blurred && { '--material-blur-opacity': blurred.opacity, '--material-layer-muted': artworkBlurSecondary(blurred) }),
    ...(treatment === 'photo' && { '--material-caption-tone': artworkCaptionTone(color.source) }),
  } as CSSProperties) : undefined;
  return { style, pending: !!src && result?.src !== src };
}

export function useMediaSurface(url: string | null | undefined, width: number, enabled = true) {
  const { style, pending } = useImageMaterial(url, enabled, 'blur');
  return { style: { ...blurStyle(enabled ? url : null, width), ...style }, pending };
}

// Inline styles for the two ways a card takes a picture's look: a plate
// tinted with its colour (.tn15), or the picture itself blurred behind
// everything (.bh15) — rev15.css.
export function tintStyle(color: string | null | undefined): CSSProperties | undefined {
  return color ? ({ ['--tint' as string]: color } as CSSProperties) : undefined;
}
// Blurred, so a small picture is enough (a 640 px cover is ~125 KB, the
// 300 px one ~35 KB and usually already loaded for the cover itself).
// `px`: the on-screen size; under 12–42 px of blur half the resolution
// looks the same, so the picture is picked for half of it.
export function blurStyle(url: string | null | undefined, px = 150): CSSProperties | undefined {
  const src = sizedImage(url, Math.round(px / 2)) ?? url;
  return src ? ({ ['--cvbg' as string]: `url('${src}')` } as CSSProperties) : undefined;
}
