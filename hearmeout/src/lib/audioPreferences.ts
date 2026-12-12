'use client';

import { useSyncExternalStore } from 'react';

const key = 'hmo.autoplay';
const changed = 'hmo:autoplay';
export const previewStarting = 'hmo:preview-starting';

export function configureAmbientAudio() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  try {
    if (session) session.type = 'ambient';
    return session?.type === 'ambient';
  } catch {
    return false;
  }
}

function read() {
  try {
    return localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', update);
  };
}

export function useAutoplay() {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function setAutoplay(on: boolean) {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
    window.dispatchEvent(new Event(changed));
  } catch {
    // The browser can disallow local storage.
  }
}

export function canAutoplayAudio() {
  if (configureAmbientAudio()) return true;
  // Older iOS browsers offer no way to respect the hardware silent switch
  // with an HTML audio element. Leave those previews to an explicit press.
  return !/iPhone|iPad|iPod/.test(navigator.userAgent)
    && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
