'use client';

import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useMotionDismiss } from '@/lib/useMotionDismiss';
import { useApp } from '@/lib/AppContext';
import { PROFILE_TAB_EVENT } from '@/lib/uiEvents';

export function CreateSheet({ close, concert }: { close: () => void; concert: () => void }) {
  const { t, showScreen } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const dismiss = useMotionDismiss(ref, close);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog ref={ref} className="create65" aria-labelledby="create65-title"
      onCancel={e => { e.preventDefault(); dismiss(); }} onClick={e => { if (e.target === e.currentTarget) dismiss(); }}>
      <div>
        <h2 id="create65-title">{t('nav.create')}</h2>
        <button className="close65" aria-label={t('shelf.cancel')} onClick={dismiss}>
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
        </button>
        <button onClick={() => { close(); concert(); }}>{t('concertLog.add')}</button>
        <button onClick={() => { close(); showScreen('discover'); }}>{t('nav.writeReview')}</button>
        <button onClick={() => { close(); window.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'shelf' })); showScreen('profile'); }}>{t('shelf.add')}</button>
      </div>
    </dialog>, document.querySelector('.rd')!
  );
}
