'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/lib/AppContext';
import { cachedJson, peekJson } from '@/lib/cachedJson';
import type { ScreenName } from '@/lib/types';
import { useStartupReady } from '@/lib/startupReadiness';

export function DeferredSection({ children, screen, warmUrl, fallback }: { children: ReactNode; screen: ScreenName; warmUrl?: string; fallback?: ReactNode }) {
  const { state, t } = useApp();
  const ready = useStartupReady();
  const anchor = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!ready || started || state.activeScreen !== screen || !anchor.current) return;
    const start = () => {
      // The mounted consumer joins the pending request through the shared cache.
      if (warmUrl && peekJson(warmUrl) == null) void cachedJson(warmUrl);
      setStarted(true);
    };
    if (typeof IntersectionObserver === 'undefined') {
      start();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      start();
    }, { rootMargin: '200px' });
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, [ready, started, state.activeScreen, screen, warmUrl]);

  return <div ref={anchor} className={started ? 'defer35' : 'defer35 defer56wait'}>
    {started ? children : fallback ?? <span className="sr" role="status">{t('app.loading')}</span>}
  </div>;
}
