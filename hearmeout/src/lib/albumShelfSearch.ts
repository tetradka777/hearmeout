import type { Album } from './types';
import { createMusicRanker } from './forgivingSearch';

const exactLabel = (label: string) => label.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
// Same exact title, artist and year normally represent duplicate catalog
// aliases; preserve named remasters/deluxe editions or different years.
export function shelfEditionKey(a: Pick<Album, 'title' | 'artist' | 'year'>): string {
  return JSON.stringify([exactLabel(a.title), exactLabel(a.artist), a.year]);
}
export function rankShelfAlbums(records: readonly Album[], query: string): Album[] {
  const seenIds = new Set<string>(), seenEditions = new Set<string>();
  const all: Album[] = [];
  for (const album of records) {
    const ids = album.spotifyId ? [album.id, album.spotifyId] : [album.id];
    const edition = shelfEditionKey(album);
    if (ids.some(id => seenIds.has(id)) || seenEditions.has(edition)) {
      // Mark both aliases even if duplicate label or id so a later copy
      // cannot re-introduce that same provider entry.
      ids.forEach(id => seenIds.add(id));
      continue;
    }
    ids.forEach(id => seenIds.add(id));
    seenEditions.add(edition);
    all.push(album);
  }
  const rank = createMusicRanker(query);
  return all.map(a => ({ a, rank:query.trim() ? Math.min(rank(a.title),rank(a.artist),rank(a.title+' '+a.artist),rank(a.artist+' '+a.title)) : 0 }))
    .filter(x=>Number.isFinite(x.rank)).sort((a,b)=>a.rank-b.rank).slice(0,8).map(x=>x.a);
}
