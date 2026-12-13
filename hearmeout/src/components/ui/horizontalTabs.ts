import type { KeyboardEvent } from 'react';

export function activateHorizontalTab(event: KeyboardEvent<HTMLElement>, preventScroll = false) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
  const current = tabs.findIndex(tab => tab === event.target || tab.contains(event.target as Node));
  if (current < 0) return;

  let next: number;
  switch (event.key) {
    case 'Home': next = 0; break;
    case 'End': next = tabs.length - 1; break;
    case 'ArrowLeft': next = (current + tabs.length - 1) % tabs.length; break;
    case 'ArrowRight': next = (current + 1) % tabs.length; break;
    default: return;
  }
  event.preventDefault();
  tabs[next].focus({ preventScroll });
  tabs[next].click();
}
