import test from 'node:test';
import assert from 'node:assert/strict';
import { yearHighlights } from './yearHighlights';

test('year stories count unique recordings, rank albums by time, and use local listening days', () => {
  const song = {
    track_id: 'a', track_title: 'a song', artist_id: 'p', artist: 'an artist',
    album_id: 'x', album: 'first album', cover_url: null, genre: 'rock',
    release_year: 1996, duration_ms: 60_000,
  };
  const data = yearHighlights([
    { ...song, played_at: '2026-02-01T22:30:00Z' },
    { ...song, track_id: 'b', track_title: 'b song', album_id: 'y', album: 'second album',
      duration_ms: 180_000, release_year: 2020, played_at: '2026-02-01T21:59:00Z' },
    { ...song, played_at: '2026-01-31T23:15:00Z' },
  ], 2026, 2 * 60 * 60_000);
  assert.equal(data.first?.at, '2026-01-31T23:15:00Z');
  assert.equal(data.days, 2);
  assert.equal(data.uniqueSongs, 2);
  assert.equal(data.topSongs[0].track.plays, 2);
  assert.equal(data.topAlbums[0].title, 'second album');
  assert.equal(data.decades[0].decade, 1990);
  assert.equal(data.months[1], 5);
});
