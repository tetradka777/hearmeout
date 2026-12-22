import type { ArtistRelease } from './types';
import { fuzzyLibraryQuery, rankMusicMatch, suggestMusicNames } from './forgivingSearch';

export type LibraryArtist = { id: string; name: string; type?: string; score?: string | number };
export type LibraryReleaseGroup = {
  id: string;
  title: string;
  score?: string | number;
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

export type LibrarySearchResult = { artists: LibraryArtist[]; groups: LibraryReleaseGroup[]; partial: boolean; suggestions: string[] };

const libraryBase = 'https://musicbrainz.org/ws/2/';
const releaseNames = (g: LibraryReleaseGroup) => [g.title, ...(g['artist-credit'] || []).map(x => x.name)];

export async function searchLibrary(query: string, signal?: AbortSignal, selection = { artists: true, records: true }): Promise<LibrarySearchResult> {
  const exact = query.trim().toLowerCase().replace(/([+!(){}\[\]^"~*?:\\/])/g, '\\$1');
  const fuzzy = fuzzyLibraryQuery(query);
  const artistLookup = (q: string) => lookup<{ artists: LibraryArtist[] }>(libraryBase + 'artist/?query=' + encodeURIComponent(q) + '&fmt=json&limit=6', signal);
  const groupLookup = (q: string) => lookup<{ 'release-groups': LibraryReleaseGroup[] }>(libraryBase + 'release-group/?query=' + encodeURIComponent(q) + '&fmt=json&limit=8', signal);
  const [a, g] = await Promise.allSettled([
    selection.artists ? artistLookup(exact) : Promise.resolve({artists: [] as LibraryArtist[]}),
    selection.records ? groupLookup(exact) : Promise.resolve({'release-groups': [] as LibraryReleaseGroup[]}),
  ]);
  signal?.throwIfAborted();
  let artists = a.status === 'fulfilled' ? a.value.artists || [] : [];
  let groups = g.status === 'fulfilled' ? g.value['release-groups'] || [] : [];
  let partial = a.status === 'rejected' || g.status === 'rejected';
  // The provider may return low-score noise instead of an empty array.
  // Preserve credible aliases (high score) and unknown score records.
  const credible = (names: string[], score?: number | string) => names.some(name => Number.isFinite(rankMusicMatch(query, name))) || score == null || Number(score) >= 80;
  artists = artists.filter(x => credible([x.name], x.score));
  groups = groups.filter(x => credible(releaseNames(x), x.score));
  // Only retry a successful category without credible results; never retry an outage
  // with alternate queries. Existing rate limiting/cache applies to this round.
  const [fa, fg] = await Promise.allSettled([
    selection.artists && a.status === 'fulfilled' && !artists.length && fuzzy ? artistLookup(fuzzy) : Promise.resolve(null),
    selection.records && g.status === 'fulfilled' && !groups.length && fuzzy ? groupLookup(fuzzy) : Promise.resolve(null),
  ]);
  signal?.throwIfAborted();
  partial ||= fa.status === 'rejected' || fg.status === 'rejected';
  if (fa.status === 'fulfilled' && fa.value) artists = (fa.value.artists || []).filter(x => Number.isFinite(rankMusicMatch(query, x.name)));
  if (fg.status === 'fulfilled' && fg.value) groups = (fg.value['release-groups'] || []).filter(x => releaseNames(x).some(name => Number.isFinite(rankMusicMatch(query, name))));
  artists.sort((x, y) => rankMusicMatch(query, x.name) - rankMusicMatch(query, y.name));
  const groupRank = (x: LibraryReleaseGroup) => Math.min(...releaseNames(x).map(n => rankMusicMatch(query, n)));
  groups.sort((x,y) => groupRank(x) - groupRank(y));
  const suggestions = suggestMusicNames(query, [...artists.map(x => x.name), ...groups.flatMap(releaseNames)]);
  return { artists, groups, partial, suggestions };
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
