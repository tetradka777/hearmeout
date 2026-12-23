import type { NextRequest } from 'next/server';
import { trustedClientAddress } from './guard';

// Per-process fallback/additional limit; the proxy also uses durable DB
// buckets. Preserve each key's own window; capacity never evicts active limits.
export function createRateLimiter(capacity = 5000, clock = Date.now) {
  const buckets = new Map<string,{ hits: number[]; windowMs: number; max: number; seen: number }>();
  let lastSweep = -Infinity;
  function bucket(key: string, max: number, windowMs: number) {
    const now = clock();
    let entry = buckets.get(key);
    if (!entry && buckets.size >= capacity && now - lastSweep >= 1000) {
      lastSweep = now;
      for (const [k,v] of buckets) if (now - (v.hits.at(-1) ?? v.seen) >= v.windowMs) buckets.delete(k);
    }
    if (!entry) {
      if (buckets.size >= capacity) return null;
      entry = { hits: [], windowMs, max, seen: now };
      buckets.set(key, entry);
    }
    entry.hits = entry.hits.filter(at => now - at < entry!.windowMs);
    entry.seen = now;
    return entry;
  }
  function under(key: string, max: number, windowMs: number) {
    const entry = bucket(key,max,windowMs);
    return !!entry && entry.hits.length < entry.max;
  }
  function hit(key: string) {
    const entry = buckets.get(key);
    if (entry && entry.hits.length < entry.max) entry.hits.push(clock());
  }
  function take(key: string,max: number,windowMs: number) {
    if (!under(key,max,windowMs)) return false;
    hit(key);
    return true;
  }
  return {under,hit,take};
}
const limiter = createRateLimiter();
export const underLimit = limiter.under;
export const hit = limiter.hit;
export const takeLimit = limiter.take;

// Match the proxy's trusted ingress address rule and fail closed to a common bucket.
export function clientIp(request: NextRequest): string {
  return trustedClientAddress(request.headers.get('x-forwarded-for'));
}