'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { sizedImage } from './imageSize';
import { artworkSurface } from './artworkColor';

// Cache the rendered surface per image. Cross-origin failures keep the existing fallback.
const cache = new Map<string, Promise<string | null>>();

// Colours already worked out, kept in the browser (by picture, so it's the
// same for every account): a cover's colour no longer costs a download on
// the next visit. Only real answers are kept, the newest STORE_MAX.
const STORE_KEY = 'hmo-img-colors-v2';
const STORE_MAX = 800;
let stored: Map<string, string> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function storedColors(): Map<string, string> {
  if (stored) return stored;
  stored = new Map();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) for (const [k, v] of JSON.parse(raw) as [string, string][]) {
      if (/^#[0-9a-f]{6}$/.test(v)) stored.set(k, v);
    }
  } catch { /* no storage */ }
  return stored;
}
function remember(key: string, color: string): void {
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

function sampleImage(img: HTMLImageElement): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(img, 0, 0, 24, 24);
  return artworkSurface(context.getImageData(0, 0, 24, 24).data);
}
export function imageColor(url: string): Promise<string | null> {
  // The smallest variant is plenty for a 24×24 sample (64 px ≈ 3 KB
  // instead of the 300 px ≈ 35 KB cover).
  const src = sizedImage(url, 24) ?? url;
  let p = cache.get(src);
  if (!p) {
    const known = storedColors().get(src);
    p = known ? Promise.resolve(known) : new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        let c: string | null = null;
        try { c = sampleImage(img); } catch { /* unreadable */ }
        if (c) remember(src, c);
        resolve(c);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

// Colours for several pictures at once, by url (missing until known).
export function useImageColors(urls: (string | null | undefined)[]): Record<string, string> {
  const [colors, setColors] = useState<Record<string, string>>({});
  const key = urls.filter(Boolean).join('|');
  useEffect(() => {
    let cancelled = false;
    for (const u of key ? key.split('|') : []) {
      imageColor(u).then((c) => { if (c && !cancelled) setColors((prev) => (prev[u] === c ? prev : { ...prev, [u]: c })); });
    }
    return () => { cancelled = true; };
  }, [key]);
  return colors;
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
