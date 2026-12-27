import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { leadingAlbum, percentageShares, rankRecapAlbums } from './designMetrics';

test('recap album leader follows visible plays even when a single track lasts longer', () => {
  assert.deepEqual(leadingAlbum([
    { album_id: 'a', cover_url: 'a.jpg', duration_ms: 600000 },
    { album_id: 'b', cover_url: 'b.jpg', duration_ms: 120000 },
    { album_id: 'b', cover_url: null, duration_ms: 120000 },
    { album_id: null, cover_url: 'unknown.jpg', duration_ms: 900000 },
  ]), { albumId: 'b', cover: 'b.jpg', plays: 2 });
  assert.equal(leadingAlbum([]), null);
});

test('genre shares preserve order and total exactly 100 after rounding', () => {
  assert.deepEqual(percentageShares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percentageShares([28, 27, 24, 13, 8]), [28, 27, 24, 13, 8]);
  assert.deepEqual(percentageShares([]), []);
  assert.deepEqual(percentageShares([0, 0]), [0, 0]);
});

test('recap orders the full album set by plays before taking five, with time breaking ties', () => {
  const rows = [20, 17, 20, 12, 12, 18].flatMap((plays, index) =>
    Array.from({length: plays}, () => ({
      album_id: String(index), cover_url: null, duration_ms: [250000, 280000, 100000, 160000, 150000, null][index],
    })));
  const top = rankRecapAlbums(rows.reverse()).slice(0, 5);
  assert.deepEqual(top.map(a => a.plays), [20, 20, 18, 17, 12]);
  assert.deepEqual(top.map(a => a.albumId), ['0', '2', '5', '1', '3']);
  assert.equal(leadingAlbum(rows)?.albumId, top[0].albumId);
});
