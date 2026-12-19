'use client';

import { useLayoutEffect, useRef } from 'react';

export function useTabRail<T extends HTMLElement>(selected: string, active: boolean) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!active || !rail) return;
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
      if (tab.left < bounds.left || tab.right > bounds.right) {
        rail.scrollTo({ left: rail.scrollLeft + tab.left - bounds.left - 10, behavior: 'instant' });
      }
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
    const observer = new ResizeObserver(updateSelection);
    observer.observe(rail);
    rail.addEventListener('focusin', onFocus);
    rail.addEventListener('mousedown', onMouseDown);
    rail.addEventListener('scroll', updateEdge, { passive: true });
    return () => {
      clippedTab?.removeAttribute('data-clipped-start62');
      observer.disconnect();
      rail.removeEventListener('focusin', onFocus);
      rail.removeEventListener('mousedown', onMouseDown);
      rail.removeEventListener('scroll', updateEdge);
    };
  }, [selected, active]);
  return ref;
}
