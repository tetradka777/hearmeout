'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

// For the existing portaled panels only. Native <dialog> handles its own focus.
export function usePanelFocus(onClose: () => void, provided?: RefObject<HTMLDivElement | null>) {
  const inner = useRef<HTMLDivElement>(null);
  const panel = provided ?? inner;

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    const opener = document.activeElement;
    node.focus({ preventScroll: true });
    return () => {
      const target = opener instanceof HTMLElement && opener !== document.body && opener.isConnected && opener.getClientRects().length && !opener.closest('[hidden],[inert]')
        ? opener : document.getElementById('main');
      target?.focus({ preventScroll: true });
      // WebKit can reset focus after removing the old focused panel.
      queueMicrotask(() => {
        if (document.activeElement === document.body && target?.isConnected && target.getClientRects().length) target.focus({ preventScroll: true });
      });
    };
  }, [panel]);

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    function navigate(event: KeyboardEvent) {
      if (!node || event.defaultPrevented || event.isComposing) return;
      // Only the topmost visible modal controls focus. If a browser moved focus
      // to the background during a pending action, the next Tab brings it back.
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role=dialog][aria-modal=true],dialog[open]'))
        .filter(el => el.getClientRects().length && !el.closest('[hidden],[inert]'));
      if (dialogs.at(-1) !== node) return;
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
      if (!node.contains(document.activeElement) || document.activeElement === node || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [onClose,panel]);

  return panel;
}
