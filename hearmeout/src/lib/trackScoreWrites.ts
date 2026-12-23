// Serialize only the writes for the same account/recording. A later clear
// cannot be overwritten by an older request that completes out of order.
const tails = new Map<string, Promise<void>>();
export function serializeTrackWrite<T>(key: string, write: () => Promise<T>): Promise<T> {
  const next = (tails.get(key) ?? Promise.resolve()).then(write);
  const tail = next.then(() => undefined, () => undefined);
  tails.set(key, tail);
  void tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
  return next;
}
