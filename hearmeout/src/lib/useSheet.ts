'use client';

import { useLayoutEffect, useRef, type PointerEvent } from 'react';
import { decideAxis, motionAllowed, sheetTravel, shouldDismissSheet } from './motionQuality';
import { tapFeedback } from './tapFeedback';
import { useApp } from './AppContext';

// Only the non-interactive header accepts a swipe. Body scrolling, zoom and
// text selection elsewhere remain native; no document-level pointer listeners.
export function useSheet(onClose: () => void) {
  const { state: { activeScreen } } = useApp();
  const route = useRef(activeScreen);
  const header = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number; y: number; time: number; axis: 'x' | 'y' | null } | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const travel = useRef(0);
  const exit = useRef<Animation | null>(null);
  const backdropExit = useRef<Animation | null>(null);
  const settle = useRef<Animation | null>(null);
  const frame = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => { closeRef.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    if (route.current !== activeScreen) closeRef.current();
  }, [activeScreen]);
  useLayoutEffect(() => () => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    exit.current?.cancel();
    backdropExit.current?.cancel();
    settle.current?.cancel();
    panelRef.current?.style.removeProperty('translate');
  }, []);

  function clearMotion() {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
    settle.current?.cancel();
    settle.current = null;
    panelRef.current?.style.removeProperty('translate');
  }
  function dismiss() {
    const panel = header.current?.closest<HTMLElement>('[role=dialog]');
    if (exit.current) return;
    const from = travel.current;
    start.current = null;
    travel.current = 0;
    clearMotion();
    if (!panel?.animate || !motionAllowed()) { closeRef.current(); return; }
    const animation = panel.animate(
      [{ opacity: 1, translate: `0 ${from}px` }, { opacity: 0, translate: `0 ${from + 22}px` }],
      { duration: 160, easing: 'cubic-bezier(.36,0,1,.65)', fill: 'forwards' });
    exit.current = animation;
    const backdrop = panel.parentElement;
    if (backdrop?.classList.contains('modalbg')) {
      backdropExit.current = backdrop.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: 160, easing: 'ease-out', fill: 'forwards' });
    }
    animation.onfinish = () => { if (exit.current === animation) closeRef.current(); };
  }
  function reset() {
    const panel = panelRef.current;
    const from = travel.current;
    travel.current = 0;
    clearMotion();
    if (!panel?.animate || !from || !motionAllowed()) return;
    const animation = panel.animate([{ translate: `0 ${from}px` }, { translate: '0 0' }],
      { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' });
    settle.current = animation;
    animation.onfinish = () => { if (settle.current === animation) settle.current = null; };
  }
  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (start.current?.id !== event.pointerId) return;
    start.current = null;
    reset();
  }
  return { dismiss, handle: {
    ref: header,
    'data-sheet92': '',
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (exit.current || event.pointerType !== 'touch' || !event.isPrimary || window.innerWidth >= 900 ||
          (event.target as Element).closest('button,a,input,select,textarea,[role=button],[contenteditable=true]') || (window.visualViewport?.scale ?? 1) !== 1) return;
      clearMotion();
      travel.current = 0;
      panelRef.current = header.current?.closest<HTMLElement>('[role=dialog]') ?? null;
      start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), axis: null };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const origin = start.current;
      if (!origin || origin.id !== event.pointerId) return;
      const dx = event.clientX - origin.x, dy = event.clientY - origin.y;
      origin.axis ??= decideAxis(dx, dy);
      if (origin.axis !== 'y' || !motionAllowed()) return;
      travel.current = sheetTravel(dy);
      if (frame.current == null) frame.current = requestAnimationFrame(() => {
        frame.current = null;
        panelRef.current?.style.setProperty('translate', `0 ${travel.current}px`);
      });
    },
    onPointerCancel: cancel,
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) { if (event.target === event.currentTarget) cancel(event); },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const origin = start.current;
      if (!origin || origin.id !== event.pointerId) return;
      start.current = null;
      if (origin.axis === 'y' && shouldDismissSheet(event.clientX - origin.x, event.clientY - origin.y, performance.now() - origin.time)) {
        tapFeedback();
        dismiss();
      } else reset();
    },
  }};
}