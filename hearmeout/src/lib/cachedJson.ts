'use client';
import { useScopedState } from '@/lib/useScopedState';

import { useCallback, useEffect, useSyncExternalStore } from 'react';

// Account responses live only in this page, never restored before authentication.
const FRESH_MS = 30000;
const STORE_PREFIX = 'hmo-json-v1:';
const OWNER_KEY = 'hmo-json-owner';
type Entry = { at: number; data: unknown; bytes: number; expires: number };
type ReadOptions = { timeoutMs?: number; force?: boolean; sensitive?: boolean; maxAgeMs?: number };
const isDiaryUrl = (url: string) => /^\/api\/diary(?:\?|$)/.test(url);
const isAudienceSensitive = (url: string) => /^\/api\/(?:users|shelf|reviews|feed|recap|groups|match|social)(?:[/?]|$)/.test(url) || /^\/api\/(?:albums|artist)\/[^/?]+\/(?:reviews|friends)(?:[/?]|$)/.test(url);

const mem = new Map<string, Entry>();
// Budget retained responses, independently of freshness. The live identity
// is a session sentinel used by refreshMe and is never displaced by a shelf.
const MAX_ENTRIES = 192;
const MAX_BYTES = 6 * 1024 * 1024;
let bytes = 0;
const controllers = new Map<string, AbortController>();
function drop(url: string) {
  bytes -= mem.get(url)?.bytes ?? 0;
  mem.delete(url);
}
function cancel(url: string) {
  controllers.get(url)?.abort();
  controllers.delete(url);
  inflight.delete(url);
}
function read(url: string) {
  const item = mem.get(url);
  if (!item) return;
  if (item.expires <= Date.now()) { drop(url); return; }
  mem.delete(url);
  mem.set(url, item);
  return item;
}

const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<(data: unknown) => void>>();
let owner: string | null = null;
let generation = 0;
const ownerListeners = new Set<() => void>();
const subscribeOwner = (fn: () => void) => { ownerListeners.add(fn); return () => { ownerListeners.delete(fn); }; };
export const ownerVersion = () => generation;
const serverOwnerVersion = () => 0;
export function setJsonCacheOwner(userId: string | null): void {
  if (owner === userId) return;
  generation++;
  mem.clear();
  bytes = 0;
  controllers.forEach(controller => controller.abort());
  controllers.clear();
  inflight.clear();
  owner = userId;
  ownerListeners.forEach(fn => fn());
}

export function peekJson<T>(url: string): T | null {
  return (read(url)?.data as T | undefined) ?? null;
}

// How old the stored copy is (ms), or null without one.
export function jsonAge(url: string): number | null {
  const e = read(url);
  return e ? Date.now() - e.at : null;
}

export function storeJson(url: string, data: unknown): void {
  drop(url);
  const at = Date.now();
  const identity = url === '/api/me';
  const personal = /^\/api\/(users|stats|recap|diary|shelf|loved|later|reviews|rate-queue|friends|notifications|recommendations|album-swaps|concert-attendance|groups|feed|match|social|ratings)(?:[/?]|$)/.test(url);
  const size = identity ? 0 : 2 * (url.length + (JSON.stringify(data)?.length ?? 0));
  const expires = identity ? Infinity : at + (personal || isAudienceSensitive(url) ? 5 * 60_000 : 3 * 3600_000);
  if (size <= MAX_BYTES) {
    mem.set(url, { at, data, bytes: size, expires });
    bytes += size;
    for (const [key, value] of mem) {
      if (key !== '/api/me' && (value.expires <= at || bytes > MAX_BYTES || mem.size > MAX_ENTRIES)) drop(key);
    }
  }
  listeners.get(url)?.forEach((fn) => fn(data));
}

// Forget answers whose URL starts with this (after a change on the server).
export function invalidateJson(prefix: string): void {
  const keys = new Set([...mem.keys(), ...inflight.keys(), ...listeners.keys()]);
  for (const url of keys) {
    if (!url.startsWith(prefix)) continue;
    cancel(url); // A request started before a visibility change cannot restore old content.
    if (isAudienceSensitive(url) || isDiaryUrl(url)) {
      drop(url);
      listeners.get(url)?.forEach(fn => fn(null));
      if (listeners.get(url)?.size) void cachedJson(url, { force: true, sensitive: true });
    } else {
      const entry = mem.get(url);
      if (entry) entry.at = 0;
    }
  }
}

function evictDenied(url: string): void {
  // Losing access on a later diary page also revokes the already displayed
  // first page. Cancel pending siblings so an older response cannot restore it.
  const diaryUser = isDiaryUrl(url) ? new URL(url, 'http://cache.local').searchParams.get('userId') : null;
  const keys = new Set([...mem.keys(), ...inflight.keys(), ...listeners.keys(), url]);
  for (const key of keys) {
    if (key !== url && !(diaryUser && isDiaryUrl(key) && new URL(key, 'http://cache.local').searchParams.get('userId') === diaryUser)) continue;
    drop(key);
    cancel(key);
    listeners.get(key)?.forEach((fn) => fn(null));
  }
}

// The answer: the copy if it's fresh (or `force` is off and a request is
// already out), otherwise a new request. Resolves to null on failure when
// there's no copy at all.
export function cachedJson<T>(url: string, opts: ReadOptions = {}): Promise<T | null> {
  const hit = read(url);
  if (!opts.force && !opts.sensitive && hit && hit.at > 0 && Date.now() - hit.at < (opts.maxAgeMs ?? FRESH_MS)) return Promise.resolve(hit.data as T);
  const pending = inflight.get(url);
  if (pending && !opts.force && !opts.sensitive) return pending as Promise<T | null>;
  const requestGeneration = generation;
  let denied = false;
  const controller = new AbortController();
  controllers.get(url)?.abort();
  controllers.set(url, controller);
  const timer = opts.timeoutMs ? setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;
  const p = fetch(url, { signal: controller.signal })
    .then((r) => { denied = r.status === 401 || r.status === 403; return r.ok ? (r.json() as Promise<T>) : null; })
    .catch(() => null)
    .then((v) => {
      if (timer !== undefined) clearTimeout(timer);
      // An answer started by a different account must neither repopulate
      // this account's store nor reach a still-mounted caller.
      if (requestGeneration !== generation) return null;
      // A forced refresh can finish first. An older answer must not
      // overwrite it or remove the request newer callers are sharing.
      if (inflight.get(url) !== p) return opts.sensitive ? null : (read(url)?.data as T | undefined) ?? null;
      inflight.delete(url);
      controllers.delete(url);
      if (denied) {
        evictDenied(url);
        return null;
      }
      if (v == null) return opts.sensitive ? null : (read(url)?.data as T | undefined) ?? null;
      storeJson(url, v);
      return v;
    });
  inflight.set(url, p);
  return p;
}

// Warm the cache without waiting.
export function prefetchJson(url: string): Promise<unknown> {
  return cachedJson(url);
}

// A screen's view of one URL: the stored copy right away, then the fresh
// answer (and any later refresh another screen triggers). `reload` forces a
// new request, e.g. after the user changed something. `failed`: the request
// failed and there's no copy to show.
export function useCachedJson<T>(url: string | null, opts: { sensitive?: boolean; maxAgeMs?: number } = {}): { data: T | null; failed: boolean; reload: () => Promise<T | null> } {
  const sensitive = !!opts.sensitive;
  const maxAgeMs = opts.maxAgeMs;
  const version = useSyncExternalStore(subscribeOwner, ownerVersion, serverOwnerVersion);
  type View = { url: string | null; version: number; data: T | null; confirmed: boolean; failed: boolean };
  const [view, setView] = useScopedState<View>(JSON.stringify([url, version, sensitive, maxAgeMs]), { url, version, data: url && !sensitive ? peekJson<T>(url) : null, confirmed: false, failed: false });
  useEffect(() => {
    let active = true;
    if (!url) return;
    const receive = (d: unknown) => { if (active) setView({ url, version, data: d as T | null, confirmed: d != null, failed: d == null }); };
    const set = listeners.get(url) || new Set(); set.add(receive); listeners.set(url, set);
    void cachedJson<T>(url, { sensitive, force: sensitive, maxAgeMs }).then(receive);
    return () => { active = false; set.delete(receive); if (!set.size) listeners.delete(url); };
  }, [url, sensitive, version, maxAgeMs, setView]);
  const reload = useCallback(async () => {
    if (!url) return null;
    setView(previous => previous.url === url && previous.version === version ? { ...previous, failed: false } : previous);
    const data = await cachedJson<T>(url, { force: true, sensitive, maxAgeMs });
    setView(previous => previous.url === url && previous.version === version ? { url, version, data, confirmed: data != null, failed: data == null } : previous);
    return data;
  }, [url, sensitive, version, maxAgeMs, setView]);
  // A changed URL/account must never render the previous resource, even for
  // the commit before its effect runs (which could expose stale action ids).
  const current = view.url === url && view.version === version;
  return { data: current ? (sensitive && !view.confirmed ? null : view.data) : url && !sensitive ? peekJson<T>(url) : null, failed: current && view.failed, reload };
}

// Purge every legacy account cache on shared devices.
if (typeof window !== 'undefined') {
  try {
    const ls = window.localStorage;
    ls.removeItem(OWNER_KEY);
    for (let i=ls.length-1;i>=0;i--) {
      const key=ls.key(i);
      if (key?.startsWith(STORE_PREFIX)) ls.removeItem(key);
    }
  } catch { /* Storage unavailable */ }
}

const PAGE_REFRESH_MS = 3600 * 1000;
export async function cachedPage<T>(url: string): Promise<T> {
  const hit = peekJson<T>(url);
  if (hit != null) {
    if ((jsonAge(url) ?? Infinity) > PAGE_REFRESH_MS) void cachedJson(url);
    return hit;
  }
  const v = await cachedJson<T>(url);
  if (v == null) throw new Error('page_failed');
  return v;
}
