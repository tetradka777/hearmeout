'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { adjustRating, pointerRating, shouldApplyRatingPointer } from '@/lib/ratingInput';
import { decideAxis } from '@/lib/motionQuality';
import { tapFeedback } from '@/lib/tapFeedback';

// Pixel-exact port of the prototype's star rendering (reference/app.js
// `stars()` + `.st`/`.s0`/`.sf` in reference/styles.css): five independent
// stars, each its own absolutely-positioned pair of the same SVG polygon
// (not a text glyph) — an outline copy at 45% opacity, and a filled copy
// clipped to that one star's own 0–100% fill. Clipping per star (not one
// shared clip across all five) is what the prototype actually does, and
// it matters: with the 3px gap between stars, a single whole-row clip
// would cut through the gaps at a slightly different point than five
// independent per-star clips do.
const STAR_POINTS = '12,2.5 14.9,9 22,9.6 16.6,14.3 18.3,21.3 12,17.6 5.7,21.3 7.4,14.3 2,9.6 9.1,9';

function StarGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" style={{ width: size, height: size, display: 'block' }}>
      <polygon points={STAR_POINTS} />
    </svg>
  );
}

function FiveStars({ value, size }: { value: number; size: number }) {
  const r = value || 0;
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => {
        const f = Math.max(0, Math.min(1, r - i)) * 100;
        return (
          <span key={i} className="st" style={{ width: size, height: size }}>
            <span className="s0"><StarGlyph size={size} /></span>
            <span className="sf" style={{ width: `${f}%` }}><StarGlyph size={size} /></span>
          </span>
        );
      })}
    </>
  );
}

export function Stars({ value, size = 22, onDark = false }: { value: number; size?: number; onDark?: boolean }) {
  return <span className={`stars${onDark ? ' on-dark' : ''}`}><FiveStars value={value} size={size} /></span>;
}

export function StarSlider({ value, onChange, size = 28, onDark = false, disabled = false }: { value: number; onChange: (v: number) => void; size?: number; onDark?: boolean; disabled?: boolean }) {
  const { t } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | null; left: number; width: number } | null>(null);
  const last = useRef(value);

  // The slider geometry is sampled once per gesture and the value is quantized.
  // Avoid layout reads and duplicate context writes on every pointer event.
  function apply(clientX: number, deliberateTap = false) {
    const g = gesture.current;
    if (!g) return;
    const next = pointerRating(clientX, g.left, g.width);
    if (next === last.current) return;
    if (deliberateTap || Math.floor(next) !== Math.floor(last.current)) tapFeedback();
    last.current = next;
    onChange(next);
  }
  function clear(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging16;
  }
  // Mirrors the prototype's key map exactly: Left/Down -0.1, Right/Up
  // +0.1, Shift multiplies the step by 5 (so Shift+arrow is ±0.5, the
  // same amount PageUp/PageDown apply directly), Home/End jump to the
  // min/max via a deliberately oversized offset that then gets clamped.
  function onKey(e: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 0.5, PageDown: -0.5, Home: -5, End: 5 };
    const st = steps[e.key];
    if (st === undefined || disabled) return;
    e.preventDefault();
    const delta = e.shiftKey ? st * 5 : st;
    onChange(adjustRating(value, Math.round(delta * 10)));
  }

  return (
    <div
      ref={ref}
      className={`stars rs${onDark ? ' on-dark' : ''}`}
      role="slider"
      aria-label={t('album.ratingOne')}
      tabIndex={disabled ? -1 : 0} aria-disabled={disabled}
      aria-valuemin={0.1}
      aria-valuemax={5}
      aria-valuenow={value || 0.1} aria-valuetext={value > 0 ? `${value.toFixed(1)} / 5` : t('album.noRatings')}
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        if (disabled || !e.isPrimary || e.button !== 0) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        last.current = value;
        gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, left: bounds.left, width: bounds.width };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (shouldApplyRatingPointer(e.pointerType, null, false)) apply(e.clientX, true);
      }}
      onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId || disabled) return;
        g.axis ??= decideAxis(e.clientX - g.x, e.clientY - g.y);
        if (!shouldApplyRatingPointer(e.pointerType, g.axis, false)) return;
        e.currentTarget.dataset.dragging16 = '';
        apply(e.clientX);
      }}
      onPointerUp={(e: PointerEvent<HTMLDivElement>) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        g.axis ??= decideAxis(e.clientX - g.x, e.clientY - g.y);
        if (!disabled && shouldApplyRatingPointer(e.pointerType, g.axis, true)) apply(e.clientX, g.axis === null);
        clear(e);
      }}
      onPointerCancel={clear}
      onLostPointerCapture={clear}
      onKeyDown={onKey}
    >
      <FiveStars value={value} size={size} />
    </div>
  );
}
