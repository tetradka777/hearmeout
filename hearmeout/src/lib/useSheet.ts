'use client';

import { useLayoutEffect, useRef, type PointerEvent } from 'react';

// Only the non-interactive header accepts a swipe. Body scrolling, zoom and
// text selection elsewhere remain native. No document-level pointer listeners.
export function useSheet(onClose: () => void) {
  const header = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const exit = useRef<Animation | null>(null);
  useLayoutEffect(() => () => {
    exit.current?.cancel();
    exit.current = null;
  }, []);

  function dismiss() {
    const panel = header.current?.closest<HTMLElement>('[role=dialog]');
    if (exit.current) return;
    if (!panel?.animate || document.documentElement.dataset.motion === 'off' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    const duration = parseFloat(getComputedStyle(panel).getPropertyValue('--motion-exit')) || 110;
    const animation = panel.animate([{ opacity: 1 }, { opacity: 0, translate: '0 8px' }],
      { duration, easing: 'ease-in', fill: 'forwards' });
    exit.current = animation;
    animation.onfinish = () => { if (exit.current === animation) onClose(); };
  }

  return { dismiss, handle: {
    ref: header,
    'data-sheet92': '',
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      start.current = null;
      if (event.pointerType !== 'touch' || !event.isPrimary || window.innerWidth >= 900 ||
          (event.target as Element).closest('button,a,input') || window.visualViewport?.scale !== 1) return;
      start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerCancel() { start.current = null; },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const origin = start.current;
      start.current = null;
      if (!origin || origin.id !== event.pointerId) return;
      const travel = event.clientY - origin.y;
      if (travel > 64 && travel > 2 * Math.abs(event.clientX - origin.x)) dismiss();
    },
  }};
}
