import type { ArtistRelease } from './types';

export type LibraryArtist = { id: string; name: string; type?: string };
export type LibraryReleaseGroup = {
  id: string;
  title: string;
  'first-release-date'?: string;
  'artist-credit'?: { name: string }[];
};

// Pace requests across typing bursts and artist navigation. Cache only successful
// responses and release the queue as soon as a stale request is cancelled.
const cache = new Map<string, { expires: number; data: unknown }>();
let nextSlot = 0;
async function lookup<T>(url: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    while (true) {
      signal?.throwIfAborted();
      const hit = cache.get(url);
      if (hit && hit.expires > Date.now()) return hit.data as T;
      const wait = nextSlot - Date.now();
      if (wait <= 0) break;
      await new Promise(resolve => setTimeout(resolve, wait));
    }
    nextSlot = Date.now() + 1050;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, 6500);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = await res.json();
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(url, { data, expires: Date.now() + 300000 });
        return data;
      }
      if (res.status === 429 || res.status === 503) {
        const retry = Number(res.headers.get('Retry-After')) || 2;
        if (retry > 5) break;
        nextSlot = Math.max(nextSlot, Date.now() + retry * 1000);
      } else if (res.status < 500) break;
    } catch {
      signal?.throwIfAborted();
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }
  throw new Error('library unavailable');
}

export async function searchLibrary(query: string, signal?: AbortSignal) {
  const q = encodeURIComponent(query.trim().toLowerCase().replace(/([+!(){}\[\]^"~*?:\\/])/g, '\\$1'));
  const base = 'https://musicbrainz.org/ws/2/';
  const [a, g] = await Promise.allSettled([
    lookup<{ artists: LibraryArtist[] }>(base + 'artist/?query=' + q + '&fmt=json&limit=6', signal),
    lookup<{ 'release-groups': LibraryReleaseGroup[] }>(base + 'release-group/?query=' + q + '&fmt=json&limit=8', signal),
  ]);
  signal?.throwIfAborted();
  const artists = a.status === 'fulfilled' ? a.value.artists : [];
  const groups = g.status === 'fulfilled' ? g.value['release-groups'] : [];
  return { artists, groups, partial: a.status === 'rejected' || g.status === 'rejected' };
}

export async function fetchArtistReleaseGroups(mbid: string): Promise<ArtistRelease[]> {
  const url = `https://musicbrainz.org/ws/2/release-group?artist=${encodeURIComponent(mbid)}&type=album%7Cep%7Csingle&fmt=json&limit=24`;
  const data = await lookup<{ 'release-groups': ArtistRelease[] }>(url);
  return ((data['release-groups'] || []) as ArtistRelease[]).sort((a, b) =>
    (a['first-release-date'] || '9999').localeCompare(b['first-release-date'] || '9999')
  );
}

export function coverArtUrl(releaseGroupId: string) {
  return `https://coverartarchive.org/release-group/${releaseGroupId}/front-250`;
}
