import test from 'node:test';
import assert from 'node:assert/strict';
import { ratingHistory } from './ratingHistory';
import { firstPlayCache, statsWindow } from './statsWindow';

test('rating history keeps ties stable and highlights independent of order', () => {
  const ratings = [
    { stars: 4, createdAt: '2026-03-01T00:00:00Z', previousStars: 0 },
    { stars: 4, createdAt: '2026-03-01T01:00:00+01:00', previousStars: 1 },
    { stars: 1, createdAt: '2026-01-01' },
    { stars: 1, createdAt: '2026-02-01' },
  ];
  const [a, b, c, d] = ratings;
  for (const sort of ['newest', 'oldest'] as const) {
    const result = ratingHistory(ratings, sort);
    assert.deepEqual(result.ordered, sort === 'newest' ? [a, b, d, c] : [c, d, a, b]);
    assert.deepEqual(result.highlights, { highest: a, lowest: d, changedMind: a });
    assert.equal(result.latest, a);
    assert.equal(result.avgScore, 2.5);
    assert.deepEqual(ratings, [a, b, c, d]);
  }
  assert.equal(ratingHistory([], 'oldest').highlights, null);
});

test('statistics compare equal elapsed windows with exclusive end dates', () => {
  const play = (time: number) => ({ played_at: new Date(time).toISOString(), duration_ms: 3, artist: 'one', artist_id: null });
  const plays = [0, 5, 6, 10, 15, 20].map(play);
  const current = { start: new Date(10), end: new Date(20) };
  const prev = { start: new Date(0), end: new Date(10) };
  const result = statsWindow(plays, current, prev, 15);
  assert.deepEqual(result.inRange, plays.slice(3, 5));
  assert.equal(result.prevMs, 3);
  assert.equal(result.listenedMs, 6);
  assert.equal(result.hourCounts[new Date(10).getHours()], 2);
  assert.deepEqual([...result.artists], ['one']);
  assert.equal(statsWindow(plays, current, prev, 21).prevMs, 9);
  assert.equal(statsWindow(plays, current, null, 15).prevMs, 0);
});

test('first plays share pending reads only within the same account and evict old entries', async () => {
  const read = firstPlayCache(30000, 1);
  let count = 0;
  const load = async () => ({ map: new Map([['artist', ++count]]), complete: true });
  const [a, again, b] = await Promise.all([read('A', load), read('A', load), read('B', load)]);
  assert.equal(a, again);
  assert.notEqual(a, b);
  assert.equal(await read('B', load), b);
  assert.notEqual(await read('A', load), a);
  assert.equal(count, 3);
});

test('failed and partial reads allow immediate retry', async () => {
  const read = firstPlayCache(30000, 1);
  await assert.rejects(read('A', async () => { throw Error('offline'); }));
  const partial = await read('A', async () => ({ map: new Map(), complete: false }));
  const full = await read('A', async () => ({ map: new Map([['artist', 1]]), complete: true }));
  assert.notEqual(partial, full);
  assert.equal(full.get('artist'), 1);
});
