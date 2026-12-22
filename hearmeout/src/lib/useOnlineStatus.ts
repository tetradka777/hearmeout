'use client';
import { useSyncExternalStore } from 'react';
function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => { window.removeEventListener('online', callback); window.removeEventListener('offline', callback); };
}
const online = () => navigator.onLine;
const serverOnline = () => true;
export function useOnlineStatus() { return useSyncExternalStore(subscribe, online, serverOnline); }