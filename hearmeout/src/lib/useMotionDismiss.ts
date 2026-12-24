'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { motionAllowed } from './motionQuality';
import { scheduleDismiss } from './motion24';

/** Keep the real modal mounted through its short exit; never clone the DOM,
 * pop a fake overlay or change focus manually. Native close/focus cleanup
 * is performed by the component once at the end. Route changes cancel it. */
export function useMotionDismiss<T extends HTMLElement>(
  panel: RefObject<T | null>, close: () => void,
) {
  const closeRef = useRef(close);
  const pending = useRef<null | (() => void)>(null);
  useLayoutEffect(() => { closeRef.current = close; }, [close]);
  useLayoutEffect(() => () => { pending.current?.(); pending.current = null; }, []);
  const dismiss = useCallback(() => {
    if (pending.current) return;
    const node = panel.current;
    if (!node || !motionAllowed()) { closeRef.current(); return; }
    node.setAttribute('data-motion-closing','');
    // Prevent repeated keyboard activation while the outgoing form is still
    // present. The original focus trap remains alive until the actual close.
    const block = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    node.addEventListener('keydown', block, true);
    node.addEventListener('click', block, true);
    node.addEventListener('submit', block, true);
    const cleanup = () => {
      node.removeAttribute('data-motion-closing');
      node.removeEventListener('keydown', block, true);
      node.removeEventListener('click', block, true);
      node.removeEventListener('submit', block, true);
    };
    const cancel = scheduleDismiss(true, () => {
      pending.current = null;
      cleanup();
      closeRef.current();
    }, (finish, ms) => {
      const timer = window.setTimeout(finish, ms);
      return () => window.clearTimeout(timer);
    });
    pending.current = () => { cancel(); cleanup(); };
  }, [panel]);
  return dismiss;
}
