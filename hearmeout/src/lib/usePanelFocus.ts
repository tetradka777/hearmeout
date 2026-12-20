'use client';

import { useLayoutEffect, useRef } from 'react';

// For the existing portaled panels only. Native <dialog> handles its own focus.
export function usePanelFocus(onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    const opener = document.activeElement;
    node.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    function navigate(event: KeyboardEvent) {
      if (!node || event.defaultPrevented || event.isComposing) return;
      if (document.activeElement !== document.body && !node.contains(document.activeElement)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      // Re-read each time. Sending, loading or selecting an item can change the set.
      const items = Array.from(node.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex], summary'
      )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
      const first = items[0] ?? node;
      const last = items[items.length - 1] ?? node;
      if (document.activeElement === document.body || document.activeElement === node || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [onClose]);

  return panel;
}
