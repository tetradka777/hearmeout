import type { FeedResponse } from '@/lib/types';

// Only coalesce simultaneous requests. Re-read privacy flags for the next one.
const memo = new Map<string, { at: number; body: Promise<FeedResponse> }>();

export function memoFeed(userId: string, tzMin: number, build: () => Promise<FeedResponse>): Promise<FeedResponse> {
  const key = `${userId}:${tzMin}`;
  const hit = memo.get(key);
  if (hit) return hit.body;
  const body = build();
  const clear=()=>{ if(memo.get(key)?.body === body) memo.delete(key) };
  void body.then(clear,clear);
  memo.set(key, { at: Date.now(), body });
  if (memo.size > 2000) memo.delete(memo.keys().next().value!);
  return body;
}

export function forgetFeed(userId: string): void {
  for (const k of [...memo.keys()]) if (k.startsWith(userId + ':')) memo.delete(k);
}
