'use client';

import { lazy, Suspense, useEffect, useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { AppShell } from './AppShell';

// Keep registration and legal controls off the signed-in startup path.
const RegisterModal = lazy(() => import('./RegisterModal').then(m => ({ default: m.RegisterModal })));
const ReviewGate = lazy(() => import('./TrustCenter').then(m => ({ default: m.ReviewGate })));

function Launch() {
  const [slow, setSlow] = useState(false);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', update);
      window.removeEventListener('online', update);
    };
  }, []);
  return <div className="rd launch13">
    <span className="logo"><span className="mk" />hearmeout</span>
    <div className="launch13state">
      <p role="status" className={slow || offline ? undefined : 'sr'}>
        {offline ? 'you’re offline' : slow ? 'still connecting…' : 'loading'}
      </p>
      {(slow || offline) && <button className="btn" onClick={() => window.location.reload()}>try again</button>}
    </div>
  </div>;
}

export function AppGate() {
  const { state, t } = useApp();
  let content = <Launch />;
  if(state.authStatus==='pending') content=<ReviewGate />;
  else if (state.authStatus === 'anonymous') {
    content = <RegisterModal />;
  } else if (state.authStatus === 'error') {
    content = <div className="rd startup42" role="status"><p>{t('generic.loadError')}</p><button className="btn" onClick={() => window.location.reload()}>{t('crash.retry')}</button></div>;
  } else if (state.authStatus === 'ready') {
    content = (
      <>
        <AppShell />
      </>
    );
  }

  return <Suspense fallback={<Launch />}>{content}</Suspense>;
}
