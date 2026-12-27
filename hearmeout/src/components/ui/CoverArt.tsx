'use client';

import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { motionAllowed } from '@/lib/motionQuality';
import { sizedImage } from '@/lib/imageSize';
import { coverImages } from '@/lib/coverImages';
import { whenNear } from '@/lib/nearViewport';
import { RowImagesContext } from '@/lib/RowImagesContext';

type Props = {
  as?: 'div' | 'span';
  elementRef?: RefObject<HTMLElement | null>;
  ariaHidden?: boolean;
  url?: string;
  fallbackLetter: string;
  className?: string;
  style?: CSSProperties;
  fallbackStyle?: CSSProperties;
  children?: ReactNode;
  onClick?: () => void;
  // Width on screen in CSS px, to load a smaller picture (lib/imageSize).
  // Taken from a numeric style.width when not given; a full-width cover
  // with neither keeps the full-size picture.
  px?: number;
};

// Covers load when they come near the screen: a hidden screen or the far
// end of a 50-card shelf used to download every picture at once. Until
// then the cover is its plain placeholder. In a sideways row the row itself
// has to come near first, then each card as the row scrolls to it (the row
// clips its cards, so the page alone can't tell).
// Mirrors the prototype's attachImageFallback(): probe the image, and if it
// 404s/errors, fall back to the gradient + first-letter treatment instead.
export function CoverArt({ as: Tag = 'div', elementRef, ariaHidden, url: rawUrl, fallbackLetter, className = '', style, fallbackStyle, children, onClick, px }: Props) {
  const size = px ?? (typeof style?.width === 'number' ? style.width : undefined);
  const variant = size ? sizedImage(rawUrl, size) : rawUrl;
  // Some CDN size variants disappear while the source image remains valid.
  const url = variant && variant !== rawUrl && coverImages.read(variant) === 'failed' ? rawUrl : variant;
  const [nearUrl, setNearUrl] = useState<string | undefined>(undefined);
  const [, changed] = useState(0);
  const ref = useRef<HTMLElement | null>(null);
  const result = url ? coverImages.read(url) : undefined;
  const rowReady = useContext(RowImagesContext);
  const near = !!url && (rowReady || nearUrl === rawUrl || result === 'loaded' || result === 'loading');

  useEffect(() => {
    const el = ref.current;
    if (!el || !url || near) return;
    return whenNear(el, () => setNearUrl(rawUrl));
  }, [url, rawUrl, near]);

  useEffect(() => {
    if (!url || !near) return;
    // Shared work and a URL-specific subscription: an old failure cannot
    // clear a different cover after navigation or an album switch.
    const started = performance.now();
    let fade: Animation | undefined;
    const stop = coverImages.watch(url, () => {
      changed(n => n + 1);
      const el = ref.current;
      // A late background is independent of its card's entry. Never fade
      // overlaid text, artwork backdrops or controls with the bitmap.
      if (!el || el.childElementCount || !el.matches('.cov,.ph,.dot,.avt,.aav') ||
          performance.now() - started < 150 || coverImages.read(url) !== 'loaded' ||
          !el.animate || !motionAllowed() || el.closest('[hidden],[inert]')) return;
      fade?.cancel();
      fade = el.animate([{opacity: 0.08}, {}], {duration: 340, easing: 'cubic-bezier(.22,.62,.32,1)'});
      fade.id = 'hmo30-art-ready';
    });
    return () => { stop(); fade?.cancel(); };
  }, [url, near]);

  useEffect(() => {
    const el = ref.current;
    if (!url || !el || result !== 'failed') return;
    const visible = () => {
      const rect = el.getBoundingClientRect();
      return !document.hidden && rect.width > 0 && rect.height > 0 && rect.bottom >= 0 && rect.top <= window.innerHeight && rect.right >= 0 && rect.left <= window.innerWidth;
    };
    const online = () => { if (visible()) coverImages.retry(url, true); };
    const resumed = () => { if (visible()) coverImages.retry(url); };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      if (!document.hidden && entries.some(entry => entry.isIntersecting)) coverImages.retry(url);
    }, { rootMargin: '100px' });
    observer?.observe(el);
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', resumed);
    return () => { observer?.disconnect(); window.removeEventListener('online', online); document.removeEventListener('visibilitychange', resumed); };
  }, [url, result]);

  const showFallback = !url || result === 'failed';
  return (
    <Tag
      ref={element => { ref.current = element; if (elementRef) elementRef.current = element; }}
      aria-hidden={ariaHidden}
      className={`${className} ${showFallback ? 'cover-fallback' : ''}`.trim()}
      style={showFallback || !near ? style : { backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', ...style, backgroundColor: 'transparent', backgroundImage: `url('${url}')` }}
      onClick={onClick}
    >
      {showFallback && <span className="fallback-letter" style={fallbackStyle}>{fallbackLetter}</span>}
      {children}
    </Tag>
  );
}
