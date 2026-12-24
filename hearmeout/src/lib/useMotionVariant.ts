'use client';
import { useState } from 'react';
import { advanceMotionRoute, type MotionRoute } from './motion24';

/** Stable across data refreshes; alternates only when the visible identity
 * actually changes. Does not remount editors or their inputs. */
export function useMotionVariant(key: string) {
  const [previous,setPrevious] = useState<MotionRoute>({key,variant:'a'});
  const next=advanceMotionRoute(previous,key);
  if(next!==previous)setPrevious(next);
  return next.variant;
}
