import type { RecapTrackRef } from './types';

type Play = {
  track_id: string | null; track_title: string | null; artist: string | null;
  artist_id: string | null; album_id: string | null; album: string | null;
  cover_url: string | null; genre: string | null; release_year: number | null;
  duration_ms: number | null; played_at: string;
};

function trackOf(play: Play, plays = 1): RecapTrackRef | null {
  return play.track_title && play.artist ? {
    title: play.track_title, artist: play.artist, cover: play.cover_url, albumId: play.album_id, plays,
  } : null;
}

export type YearHighlights = ReturnType<typeof yearHighlights>;

// The recap query already fetched these plays, most recent first.
export function yearHighlights(rows: Play[], year: number, clockShift: number) {
  const songs = new Map<string, { track: RecapTrackRef; firstAt: string; album: string | null }>();
  const albums = new Map<string, { id: string; title: string; artist: string; cover: string | null; ms: number; track: RecapTrackRef | null }>();
  const eras = new Map<number, { decade: number; plays: number; track: RecapTrackRef | null }>();
  const representatives = { artists: new Map<string, RecapTrackRef>(), genres: new Map<string, RecapTrackRef>() };
  const months = Array.from({ length: 12 }, () => ({ ms: 0, track: null as RecapTrackRef | null }));
  const days = new Set<string>();
  let first: { at: string; track: RecapTrackRef } | null = null;

  for (const play of rows) {
    const date = new Date(Date.parse(play.played_at) + clockShift);
    const track = trackOf(play);
    const duration = play.duration_ms ?? 0;
    days.add(date.toISOString().slice(0, 10));
    const month = months[date.getUTCMonth()];
    month.ms += duration;
    month.track ??= track;
    if (track) {
      first = { at: play.played_at, track };
      const key = play.track_id || JSON.stringify([track.title, track.artist]);
      const song = songs.get(key);
      if (song) {
        song.track.plays++;
        song.firstAt = play.played_at;
      } else {
        songs.set(key, { track: { ...track }, firstAt: play.played_at, album: play.album });
      }
      const artist = play.artist_id || play.artist!;
      if (!representatives.artists.has(artist)) representatives.artists.set(artist, track);
      if (play.genre && !representatives.genres.has(play.genre)) representatives.genres.set(play.genre, track);
    }
    if (play.album_id && play.album && play.artist) {
      const album = albums.get(play.album_id) ?? {
        id: play.album_id, title: play.album, artist: play.artist, cover: play.cover_url, track, ms: 0,
      };
      album.ms += duration;
      album.track ??= track;
      albums.set(album.id, album);
    }
    if (play.release_year && play.release_year >= 1900 && play.release_year <= year) {
      const decade = Math.floor(play.release_year / 10) * 10;
      const era = eras.get(decade) ?? { decade, plays: 0, track };
      era.plays++;
      era.track ??= track;
      eras.set(decade, era);
    }
  }

  return {
    year, first, days: days.size, uniqueSongs: songs.size, albumCount: albums.size,
    topAlbums: [...albums.values()].sort((a, b) => b.ms - a.ms).slice(0, 5),
    topSongs: [...songs.values()].sort((a, b) => b.track.plays - a.track.plays).slice(0, 24),
    decades: [...eras.values()].sort((a, b) => b.plays - a.plays).slice(0, 5),
    months: months.map(({ ms }) => Math.round(ms / 60000)),
    peakTrack: months.reduce((a, b) => a.ms >= b.ms ? a : b).track,
    genreTracks: Object.fromEntries([...representatives.genres].slice(0, 100)),
    artistTracks: Object.fromEntries(representatives.artists),
  };
}
