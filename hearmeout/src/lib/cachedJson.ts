'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// Account responses live only in this page, never restored before authentication.
const FRESH_MS = 30000;
const STORE_PREFIX = 'hmo-json-v1:';
const OWNER_KEY = 'hmo-json-owner';
type Entry = { at: number; data: unknown };
type ReadOptions = { force?: boolean; sensitive?: boolean; maxAgeMs?: number };
const isDiaryUrl = (url: string) => /^\/api\/diary(?:\?|$)/.test(url);
const isPrivateMusicUrl = (url: string) => isDiaryUrl(url) || /^\/api\/(?:album-swaps|concert-attendance)(?:\?|$)/.test(url);
const mem = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<(data: unknown) => void>>();
let owner: string | null = null;
let generation = 0;
const ownerListeners = new Set<() => void>();
const subscribeOwner = (fn: () => void) => { ownerListeners.add(fn); return () => { ownerListeners.delete(fn); }; };
const ownerVersion = () => generation;
const serverOwnerVersion = () => 0;
export function setJsonCacheOwner(userId: string | null): void {
  if (owner === userId) return;
  generation++;
  mem.clear();
  inflight.clear();
  owner = userId;
  ownerListeners.forEach(fn => fn());
}

export function peekJson<T>(url: string): T | null {
  return (mem.get(url)?.data as T | undefined) ?? null;
}

// How old the stored copy is (ms), or null without one.
export function jsonAge(url: string): number | null {
  const e = mem.get(url);
  return e ? Date.now() - e.at : null;
}

export function storeJson(url: string, data: unknown): void {
  mem.set(url, { at: Date.now(), data });
  listeners.get(url)?.forEach((fn) => fn(data));
}

// Forget answers whose URL starts with this (after a change on the server).
export function invalidateJson(prefix: string): void {
  for (const url of [...mem.keys()]) if (url.startsWith(prefix)) mem.set(url, { ...mem.get(url)!, at: 0 });
  // A page requested before diary CRUD must not become a fresh cache hit
  // after that mutation, even if its mounted caller ignores the old result.
  for (const url of [...inflight.keys()]) if (isPrivateMusicUrl(url) && url.startsWith(prefix)) inflight.delete(url);
}

function evictDenied(url: string): void {
  // Losing access on a later diary page also revokes the already displayed
  // first page. Cancel pending siblings so an older response cannot restore it.
  const diaryUser = isDiaryUrl(url) ? new URL(url, 'http://cache.local').searchParams.get('userId') : null;
  const keys = new Set([...mem.keys(), ...inflight.keys(), ...listeners.keys(), url]);
  for (const key of keys) {
    if (key !== url && !(diaryUser && isDiaryUrl(key) && new URL(key, 'http://cache.local').searchParams.get('userId') === diaryUser)) continue;
    mem.delete(key);
    inflight.delete(key);
    listeners.get(key)?.forEach((fn) => fn(null));
  }
}

// The answer: the copy if it's fresh (or `force` is off and a request is
// already out), otherwise a new request. Resolves to null on failure when
// there's no copy at all.
export function cachedJson<T>(url: string, opts: ReadOptions = {}): Promise<T | null> {
  const hit = mem.get(url);
  if (!opts.force && !opts.sensitive && hit && hit.at > 0 && Date.now() - hit.at < (opts.maxAgeMs ?? FRESH_MS)) return Promise.resolve(hit.data as T);
  const pending = inflight.get(url);
  if (pending && !opts.force) return pending as Promise<T | null>;
  const requestGeneration = generation;
  let denied = false;
  const p = fetch(url)
    .then((r) => { denied = r.status === 401 || r.status === 403; return r.ok ? (r.json() as Promise<T>) : null; })
    .catch(() => null)
    .then((v) => {
      // An answer started by a different account must neither repopulate
      // this account's store nor reach a still-mounted caller.
      if (requestGeneration !== generation) return null;
      // A forced refresh can finish first. An older answer must not
      // overwrite it or remove the request newer callers are sharing.
      if (inflight.get(url) !== p) return opts.sensitive ? null : (mem.get(url)?.data as T | undefined) ?? null;
      inflight.delete(url);
      if (opts.sensitive && denied) {
        evictDenied(url);
        return null;
      }
      if (v == null) return opts.sensitive ? null : (mem.get(url)?.data as T | undefined) ?? null;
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
  const [view, setView] = useState<View>(() => ({ url, version, data: url && !sensitive ? peekJson<T>(url) : null, confirmed: false, failed: false }));
  useEffect(() => {
    let active = true;
    setView({ url, version, data: url && !sensitive ? peekJson<T>(url) : null, confirmed: false, failed: false });
    if (!url) return;
    const receive = (d: unknown) => { if (active) setView({ url, version, data: d as T | null, confirmed: d != null, failed: d == null }); };
    const set = listeners.get(url) || new Set(); set.add(receive); listeners.set(url, set);
    void cachedJson<T>(url, { sensitive, force: sensitive, maxAgeMs }).then(receive);
    return () => { active = false; set.delete(receive); if (!set.size) listeners.delete(url); };
  }, [url, sensitive, version, maxAgeMs]);
  const reload = useCallback(async () => {
    if (!url) return null;
    setView(previous => previous.url === url && previous.version === version ? { ...previous, failed: false } : previous);
    const data = await cachedJson<T>(url, { force: true, sensitive, maxAgeMs });
    setView(previous => previous.url === url && previous.version === version ? { url, version, data, confirmed: data != null, failed: data == null } : previous);
    return data;
  }, [url, sensitive, version, maxAgeMs]);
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
