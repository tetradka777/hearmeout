'use client';

import { useLayoutEffect, useRef } from 'react';
import { motionAllowed, tabRevealDelta } from './motionQuality';

export function useTabRail<T extends HTMLElement>(selected: string, active: boolean) {
  const ref = useRef<T>(null);
  const last = useRef<HTMLElement | null>(null);
  const lastChange = useRef(-Infinity);
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!active || !rail) { last.current = null; return; }
    let clippedTab: Element | undefined;
    const updateEdge = () => {
      const { left } = rail.getBoundingClientRect();
      const clipped = Array.from(rail.children).find(button => {
        const bounds = button.getBoundingClientRect();
        return bounds.left < left - 1 && bounds.right > left + 1;
      });
      if (clipped === clippedTab) return;
      clippedTab?.removeAttribute('data-clipped-start62');
      clipped?.setAttribute('data-clipped-start62', '');
      clippedTab = clipped;
    };
    const reveal = (button: HTMLElement | null) => {
      if (!button) return;
      const bounds = rail.getBoundingClientRect();
      const tab = button.getBoundingClientRect();
      const delta = tabRevealDelta(bounds.left, bounds.right, tab.left, tab.right);
      if (delta) rail.scrollTo({ left: rail.scrollLeft + delta, behavior: 'instant' });
      updateEdge();
    };
    const updateSelection = () => reveal(rail.querySelector('[aria-pressed=true], [role=tab][aria-selected=true]'));
    const onFocus = (event: FocusEvent) => reveal((event.target as HTMLElement).closest('button'));
    const onMouseDown = (event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest('button');
      if (!button || event.button !== 0) return;
      // WebKit can scroll a focused sticky control to its original position.
      event.preventDefault();
      // Pointer activation must not inherit a keyboard ring from a text field.
      // Keyboard focus still follows focusin and the tablist arrow handlers.
      if (document.activeElement !== button && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    };
    updateSelection();
    // Move just the underline between two visible labels. Measure after reveal.
    const current = rail.querySelector<HTMLElement>('button[aria-pressed=true], button[aria-selected=true]');
    const from = last.current;
    last.current = current;
    const now = performance.now();
    const interrupted = now - lastChange.current < 220;
    if (from !== current) lastChange.current = now;
    if (motionAllowed() && !interrupted && from && current && from !== current && rail.contains(from) && rail.matches('.section51tabs,.profile51tabs,.filters69')) {
      const start = from.getBoundingClientRect();
      const end = current.getBoundingClientRect();
      const viewport = rail.getBoundingClientRect();
      if (end.width && start.width && start.left >= viewport.left - 1 && start.right <= viewport.right + 1) {
        current.style.setProperty('--shift92', (start.left - end.left) + 'px');
        current.style.setProperty('--ratio92', String(start.width / end.width));
        current.setAttribute('data-slide92', '');
      }
    }
    const observer = new ResizeObserver(updateSelection);
    observer.observe(rail);
    rail.addEventListener('focusin', onFocus);
    rail.addEventListener('mousedown', onMouseDown);
    rail.addEventListener('scroll', updateEdge, { passive: true });
    return () => {
      current?.removeAttribute('data-slide92');
      current?.style.removeProperty('--shift92');
      current?.style.removeProperty('--ratio92');
      clippedTab?.removeAttribute('data-clipped-start62');
      observer.disconnect();
      rail.removeEventListener('focusin', onFocus);
      rail.removeEventListener('mousedown', onMouseDown);
      rail.removeEventListener('scroll', updateEdge);
    };
  }, [selected, active]);
  return ref;
}
