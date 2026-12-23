// Deezer lookups go through authenticated own-server routes, not a CORS proxy.
// These media results are public artwork/preview data, but requests and
// pending answers still follow the account generation.
import { ownerVersion } from './cachedJson';

type Entry<T> = { until: number; value: T | null };
type Pending<T> = Promise<T | null>;

function createMediaLookup<T>(load: (key: string) => Promise<T | null>, capacity: number, ttlMs: number, missingMs = 120_000) {
  const values = new Map<string, Entry<T>>();
  const pending = new Map<string, Pending<T>>();
  let generation = ownerVersion();
  return (key: string): Pending<T> => {
    const current = ownerVersion();
    if (generation !== current) {
      generation = current;
      values.clear();
      pending.clear();
    }
    const now = Date.now();
    const hit = values.get(key);
    if (hit && now < hit.until) {
      values.delete(key); values.set(key, hit);
      return Promise.resolve(hit.value);
    }
    if (hit) values.delete(key);
    const running = pending.get(key);
    if (running) return running;
    const request = Promise.resolve().then(() => {
      if (current !== ownerVersion()) throw new Error('account changed');
      return load(key);
    }).then(value => {
      if (current !== ownerVersion()) throw new Error('account changed');
      if (generation === current && pending.get(key) === request) {
        values.set(key, { value, until: now + (value == null ? missingMs : ttlMs) });
        while (values.size > capacity) values.delete(values.keys().next().value!);
      }
      return value;
    }).finally(() => {
      if (pending.get(key) === request) pending.delete(key);
    });
    pending.set(key, request);
    return request;
  };
}

const artistPhoto = createMediaLookup<string>(async name => {
  const res = await fetch(`/api/deezer/artist-photo?name=${encodeURIComponent(name)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('request failed');
  const data = await res.json();
  return typeof data.photo === 'string' && data.photo ? data.photo : null;
}, 192, 10 * 60_000);

export async function fetchDeezerArtistPhoto(name: string): Promise<string | null> {
  const key = name.trim();
  if (!key) return null;
  try { return await artistPhoto(key); } catch { return null; }
}

// Signed preview URLs expire after 15 min; safety window remains 10 min,
// without extending the expiry on cache hits. Keep at most 160 settled
// answers; independent active requests still share their in-flight promise.
type Preview = { title: string; preview: string };
const PREVIEW_TTL_MS = 10 * 60 * 1000;
const previewLookup = createMediaLookup<Preview>(async key => {
  const [artistName, trackTitle, albumSpotifyId] = JSON.parse(key) as [string, string, string];
  const album = albumSpotifyId ? `&album=${encodeURIComponent(albumSpotifyId)}` : '';
  const res = await fetch(`/api/deezer/preview?artist=${encodeURIComponent(artistName)}&title=${encodeURIComponent(trackTitle)}${album}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('request failed');
  const data = await res.json();
  return typeof data.title === 'string' && typeof data.preview === 'string' && data.preview ? data : null;
}, 160, PREVIEW_TTL_MS);

export function fetchTrackPreview(artistName: string, trackTitle: string, albumSpotifyId?: string | null): Promise<Preview | null> {
  return previewLookup(JSON.stringify([artistName, trackTitle, albumSpotifyId ?? '']));
}

// Keep warm-download identities bounded, too. Never pre-download audio with
// Data Saver enabled or while the document is hidden.
const warmedAudio = new Map<string, number>();
let warmedGeneration = ownerVersion();
export function prefetchTrackPreview(artistName: string, trackTitle: string, albumSpotifyId?: string | null, audio = true): void {
  const current = ownerVersion();
  if (current !== warmedGeneration) { warmedGeneration = current; warmedAudio.clear(); }
  fetchTrackPreview(artistName, trackTitle, albumSpotifyId)
    .then(tr => {
      if (!audio || !tr?.preview || current !== ownerVersion() || typeof window === 'undefined' || document.hidden) return;
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
      if ((warmedAudio.get(tr.preview) ?? 0) > Date.now()) return;
      warmedAudio.delete(tr.preview);
      warmedAudio.set(tr.preview, Date.now() + PREVIEW_TTL_MS);
      while (warmedAudio.size > 64) warmedAudio.delete(warmedAudio.keys().next().value!);
      const a = new Audio();
      a.preload = 'auto';
      a.src = tr.preview;
    })
    .catch(() => {});
}
