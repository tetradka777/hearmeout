'use client';

import { createContext, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/lib/AppContext';

// Keep the request until the lazy Home screen has mounted its concert form.
export const ConcertRequest = createContext<(() => void) | null>(null);

export function CreateSheet({ close, concert }: { close: () => void; concert: () => void }) {
  const { t, openDiary, showScreen } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog ref={ref} className="create65" aria-labelledby="create65-title"
      onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <h2 id="create65-title">{t('nav.create')}</h2>
        <button className="close65" aria-label={t('diary.cancel')} onClick={close}>
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
        </button>
        <button onClick={() => { close(); concert(); }}>{t('concertLog.add')}</button>
        <button onClick={() => { close(); showScreen('discover'); }}>{t('nav.writeReview')}</button>
        <button onClick={() => { close(); openDiary(); }}>{t('diary.title')}</button>
      </div>
    </dialog>, document.querySelector('.rd')!
  );
}
