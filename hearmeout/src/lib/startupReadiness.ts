'use client';
import { useSyncExternalStore } from 'react';

let ready = false;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function markStartupReady() {
  if (ready) return;
  ready = true;
  for (const listener of [...listeners]) listener();
}
export function whenStartupReady(callback: () => void) {
  if (ready) { callback(); return () => {}; }
  const listen = () => { listeners.delete(listen); callback(); };
  return subscribe(listen);
}
export function useStartupReady() {
  return useSyncExternalStore(subscribe, () => ready, () => false);
}