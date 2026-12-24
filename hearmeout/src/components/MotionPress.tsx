'use client';
import { useEffect } from 'react';
import { motionAllowed } from '@/lib/motionQuality';
import { installPressFeedback } from '@/lib/interactionMotion';

/** Delegated pointer feedback precedes React navigation; keyboard clicks
 * also get a release pulse. No click delay and no pointermove/scroll work. */
export function MotionPress() {
  useEffect(()=>installPressFeedback(document,motionAllowed),[]);
  return null;
}
