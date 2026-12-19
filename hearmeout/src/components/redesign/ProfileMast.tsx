'use client';

import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/lib/AppContext';
import { ProfileShare } from './TopButtons';

export const ProfileSlots = createContext<HTMLElement[]>([]);

export function ProfileMast({ name, peer, color, children }: {
  name: string;
  peer?: { id: string; handle: string };
  color?: string;
  children: ReactNode;
}) {
  const { state } = useApp();
  const slots = useContext(ProfileSlots);
  const ref = useRef<HTMLDivElement>(null);
  const active = peer ? state.activeScreen === 'friend' && state.viewingUserId === peer.id : state.activeScreen === 'profile';

  useLayoutEffect(() => {
    const mast = ref.current;
    const shell = mast?.closest<HTMLElement>('.rd');
    if (!active || !mast || !shell) return;
    if (color) shell.style.setProperty('--peer70', color);
    const bars = Array.from(shell.querySelectorAll<HTMLElement>('.wrap > :is(.nav,.mobtop)'));
    const photo = mast.querySelector<HTMLElement>('.photo70');
    let edge = 0;
    let size = 0;
    let offset = 0;
    const fade = () => {
      const title = mast.querySelector('.name70');
      if (!title) return;
      const progress = (edge - title.getBoundingClientRect().top + 22) / 20;
      shell.style.setProperty('--fade70', String(Math.max(0, Math.min(1, progress))));
      if (size) {
        // Shrink from the bottom edge before the toolbar covers the portrait.
        const visible = (mast.getBoundingClientRect().top + offset + size - edge) / size;
        mast.style.setProperty('--photo70', String(Math.max(0, Math.min(1, visible))));
      }
    };
    const measure = () => {
      const bar = bars.find(node => node.offsetHeight);
      if (!bar) return;
      edge = bar.offsetHeight + (parseFloat(getComputedStyle(bar).top) || 0);
      shell.style.setProperty('--edge70', edge + 'px');
      offset = photo?.offsetTop ?? 0;
      size = photo?.offsetWidth ?? 0;
      fade();
    };
    measure();
    const observer = new ResizeObserver(measure);
    [...bars, mast].forEach(node => observer.observe(node));
    window.addEventListener('scroll', fade, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', fade);
      for (const key of ['--peer70', '--fade70', '--edge70']) shell.style.removeProperty(key);
    };
  }, [active, color]);

  return <div className="mast70" ref={ref}>
    {active && slots.map((slot, index) => createPortal(<>
      <span aria-hidden="true" className="compact70">{name}</span>
      {peer?.handle && <ProfileShare handle={peer.handle} />}
    </>, slot, String(index)))}
    {children}
  </div>;
}
