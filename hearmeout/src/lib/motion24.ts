export type MotionRoute = { key: string; variant: 'a' | 'b' };
export function advanceMotionRoute(previous: MotionRoute, key: string): MotionRoute {
  return previous.key === key ? previous : { key, variant: previous.variant === 'a' ? 'b' : 'a' };
}
export const DISMISS_MS = 180;
/** Schedule one close, or cancel it on navigation/unmount. */
export function scheduleDismiss(
  animated: boolean,
  close: () => void,
  schedule: (finish: () => void, ms: number) => () => void,
): () => void {
  if (!animated) { close(); return () => {}; }
  let pending = true;
  const cancel = schedule(() => {
    if (!pending) return;
    pending = false;
    cancel();
    close();
  }, DISMISS_MS);
  return () => { if (pending) { pending = false; cancel(); } };
}
