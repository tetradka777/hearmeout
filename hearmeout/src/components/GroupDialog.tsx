'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useApp } from '@/lib/AppContext';
import { createPortal } from 'react-dom';

export function GroupDialog({ titleId, close, children }: {
  titleId: string; close: () => void; children: ReactNode;
}) {
  const { state: { activeScreen } } = useApp();
  const origin = useRef(activeScreen);
  useLayoutEffect(() => {
    if (origin.current !== activeScreen) close();
  }, [activeScreen, close]);
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog className="dialog68 functional81" ref={ref} aria-labelledby={titleId} onCancel={close}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      {children}
    </dialog>,
    document.querySelector('.rd')!,
  );
}
