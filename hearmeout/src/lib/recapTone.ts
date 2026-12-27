import type { CSSProperties } from 'react';
import type { RecapData } from './types';
import { artworkMaterial } from './artworkColor';

// Each genre has a full-strength surface and a deeper surface of the same hue.
type Tone = readonly [surface: string, deep: string];
const GENRE_TONE = new Map<string, Tone>([
  ['rock', ['#9E332C', '#73201E']],
  ['hip-hop', ['#88470F', '#64330D']],
  ['electronic', ['#3943A3', '#2C2F76']],
  ['r&b', ['#7D326B', '#60264F']],
  ['pop', ['#A23262', '#782347']],
  ['latin', ['#9A431F', '#733216']],
]);
const OTHER_TONES: Tone[] = [
  ['#176B59', '#125045'], ['#624397', '#46326E'], ['#285F90', '#234871'],
  ['#943E30', '#6D2F26'], ['#526321', '#3D4A18'], ['#873650', '#652A3E'],
];

type RecapSource = Pick<RecapData, 'topGenres' | 'topArtists'> & { range?: { start: string } };

export function recapColors(r: RecapSource): Tone {
  const key = (r.topGenres[0]?.genre || r.topArtists[0]?.name || r.range?.start || 'recap').trim().toLowerCase();
  const genreTone = GENRE_TONE.get(key);
  if (genreTone) return genreTone;
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return OTHER_TONES[Math.abs(hash) % OTHER_TONES.length];
}

export function recapToneStyle(r: RecapSource | undefined | null): CSSProperties | undefined {
  if (!r) return undefined;
  const [surface, deep] = recapColors(r);
  const material = artworkMaterial(surface);
  return { '--rc1': surface, '--rc2': deep, '--recap-inset': material.inset } as CSSProperties;
}

// Never substitute an unrelated top album for the actual song of the period.
export function recapArtwork(r: Pick<RecapData, 'topSongs' | 'topAlbum' | 'topAlbums'> | undefined | null): string | undefined {
  const song = r?.topSongs[0];
  if (!song) return undefined;
  if (song.cover) return song.cover;
  if (!song.albumId) return undefined;
  return r?.topAlbums?.find(a => a.albumId === song.albumId && a.cover)?.cover
    || (r?.topAlbum?.albumId === song.albumId ? r.topAlbum.cover : undefined) || undefined;
}
