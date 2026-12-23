/** Keep gesture decisions deterministic across pointer events and browser engines. */
export function decideAxis(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return null;
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}
export function sheetTravel(dy: number): number {
  if (dy <= 0) return 0;
  return dy <= 80 ? dy : 80 + 120 * (1 - Math.exp(-(dy - 80) / 140));
}
export function shouldDismissSheet(dx: number, dy: number, elapsed: number): boolean {
  if (dy <= 2 * Math.abs(dx)) return false;
  return dy >= 72 || (dy >= 32 && dy / Math.max(1, elapsed) >= 0.39);
}
export function shouldSwitchTrack(dx: number, elapsed: number): boolean {
  const distance = Math.abs(dx);
  return distance >= 56 || (distance >= 24 && distance / Math.max(1, elapsed) >= 0.35);
}
export function tabRevealDelta(left: number, right: number, tabLeft: number, tabRight: number): number {
  if (tabLeft < left) return tabLeft - left - 10;
  if (tabRight > right) return tabRight - right + 10;
  return 0;
}
export function allowFeedback(reduced: boolean, now: number, previous: number): boolean {
  return !reduced && now - previous >= 75;
}
export function motionAllowed(): boolean {
  return typeof window !== 'undefined' && document.documentElement.dataset.motion !== 'off'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}