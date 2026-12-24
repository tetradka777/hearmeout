'use client';

import { useEffect } from 'react';
import { motionAllowed } from '@/lib/motionQuality';

const ACTION = 'button,a[href],summary,[role=button],[role=tab],[role=menuitem],input[type=button],input[type=submit],input[type=reset]';

/** A short click or keyboard activation can finish before the CSS :active
 * frame paints. Finish the same press on release using one delegated listener.
 * No pointermove listener, no work during scrolling, no artificial click delay. */
export function MotionPress() {
  useEffect(() => {
    const active = new Map<HTMLElement, Animation>();
    const clear = () => { for (const animation of active.values()) animation.cancel(); active.clear(); };
    const activate = (event: MouseEvent) => {
      if (!event.isTrusted || !motionAllowed()) return;
      const element = event.target instanceof Element ? event.target.closest<HTMLElement>(ACTION) : null;
      if (!element || !element.animate || element.matches(':disabled,[aria-disabled=true]') ||
          element.closest('[inert],[hidden],[data-motion-closing]')) return;
      const style = getComputedStyle(element);
      const inline = element.matches('a,summary') && style.display === 'inline';
      const currentScale = Number.parseFloat(style.scale) || 1;
      const currentOpacity = Number.parseFloat(style.opacity) || 1;
      active.get(element)?.cancel();
      const squeeze = element.matches('.tile,.cov') ? .979 : .955;
      const animation = element.animate(inline
        ? [{ opacity: currentOpacity }, { opacity:Math.min(currentOpacity,.76),offset:.25 }, { opacity:1 }]
        : [{ scale: String(currentScale) }, { scale:String(Math.min(currentScale,squeeze)),offset:.24 }, { scale:'1' }],
        {duration:185,easing:'cubic-bezier(.16,1,.3,1)'});
      animation.id = 'hmo24-activation';
      active.set(element,animation);
      const forget = () => { if (active.get(element) === animation) active.delete(element); };
      animation.onfinish = forget;
      animation.oncancel = forget;
    };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { if (!motionAllowed()) clear(); };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement,{attributeFilter:['data-motion']});
    reduced.addEventListener('change',sync);
    document.addEventListener('click',activate,true);
    return () => { document.removeEventListener('click',activate,true); reduced.removeEventListener('change',sync); observer.disconnect(); clear(); };
  },[]);
  return null;
}
