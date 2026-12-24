'use client';

import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useApp } from '@/lib/AppContext';
import { launchPhase, revealDuration } from '@/lib/launchQuality';
import { useOnlineStatus } from '@/lib/useOnlineStatus';
import { markStartupReady } from '@/lib/startupReadiness';
import { AppShell } from './AppShell';
import { RecoveryScreen } from './ui/Recovery';

const RegisterModal = lazy(() => import('./RegisterModal').then(m => ({ default: m.RegisterModal })));
const ReviewGate = lazy(() => import('./TrustCenter').then(m => ({ default: m.ReviewGate })));

// Mounted inside Suspense: start the reveal when the destination actually commits.
function Committed({children, onReady}: {children: ReactNode; onReady: () => void}) {
  useEffect(() => {
    // Let the committed shell paint once before starting the reveal.
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(onReady); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [onReady]);
  return children;
}

export function AppGate() {
  const { state, t } = useApp();
  const online = useOnlineStatus();
  const [committed, setCommitted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [slow, setSlow] = useState(false);
  const markReady = useCallback(() => setCommitted(true), []);
  const finish = useCallback(() => setFinished(true), []);
  const phase = launchPhase({auth: state.authStatus, committed, finished, online, slow});
  useEffect(() => {
    if (committed || finished) return;
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [committed, finished]);
  useEffect(() => {
    if (phase !== 'reveal') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
    const timer = window.setTimeout(finish, revealDuration(reduced) + (reduced ? 0 : 50));
    return () => clearTimeout(timer);
  }, [phase, finish]);
  useEffect(() => {
    if (phase !== 'hidden') return;
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(markStartupReady); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [phase]);
  let content = null;
  if (state.authStatus === 'pending') content = <ReviewGate />;
  else if (state.authStatus === 'anonymous') content = <RegisterModal />;
  else if (state.authStatus === 'ready') content = <AppShell />;
  const retry = () => window.location.reload();
  return <>
    {content && <div className="gate14-content" inert={phase !== 'hidden'} aria-hidden={phase !== 'hidden' ? true : undefined}>
      <Suspense fallback={null}><Committed onReady={markReady}>{content}</Committed></Suspense>
    </div>}
    {phase !== 'hidden' && <div className="gate14-overlay" data-phase={phase}>
      {phase === 'mark' || phase === 'reveal' ? <div className="launch14" role="status" aria-label="loading HearMeOut" onAnimationEnd={e => { if (e.target === e.currentTarget && phase === 'reveal') finish(); }}>
        <div className="launch14-lockup"><span className="launch14-mark" aria-hidden="true"/><span className="launch14-word" aria-hidden="true">hearmeout</span></div>
      </div> : <RecoveryScreen reason={phase} retry={retry} action={t('crash.retry')}/>}
    </div>}
  </>;
}