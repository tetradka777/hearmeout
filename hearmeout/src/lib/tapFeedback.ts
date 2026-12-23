import { allowFeedback, motionAllowed } from './motionQuality';
let previous = -Infinity;
export function tapFeedback() {
  if (typeof navigator === 'undefined' || !navigator.vibrate || document.visibilityState === 'hidden') return;
  const now = performance.now();
  if (!allowFeedback(!motionAllowed(), now, previous)) return;
  try { if (navigator.vibrate(9)) previous = now; } catch { /* Unsupported device or denied tactile feedback. */ }
}