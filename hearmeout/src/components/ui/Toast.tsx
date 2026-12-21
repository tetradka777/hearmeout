'use client';

import { useEffect } from 'react';
import { useApp } from '@/lib/AppContext';

export function Toast() {
  const { state, t, showToast } = useApp();
  useEffect(() => {
    const offline = () => showToast(t('toast.offline'));
    window.addEventListener('offline', offline);
    return () => window.removeEventListener('offline', offline);
  }, [showToast, t]);
  return (
    <div role="status" aria-atomic="true" className={`toast ${state.toast ? 'show' : ''}`}>{state.toast}</div>
  );
}
