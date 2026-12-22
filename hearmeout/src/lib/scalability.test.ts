import test from 'node:test';
import assert from 'node:assert/strict';
import { cachedJson, invalidateJson, peekJson, setJsonCacheOwner, storeJson } from './cachedJson';
import { fetchCompleteRows, visitCompletePages } from './supabasePaginate';
import { groupActivity } from './groupActivity';

test('bounded account cache protects identity and recently read pages under count and byte pressure', t => {
  setJsonCacheOwner('first');
  t.after(() => setJsonCacheOwner(null));
  storeJson('/api/me', 'first');
  for (let i = 0; i < 191; i++) storeJson('/page/' + i, i);
  assert.equal(peekJson('/page/0'), 0);
  storeJson('/page/191', 191);
  assert.equal(peekJson('/page/1'), null);
  assert.equal(peekJson('/page/0'), 0);
  for (let i = 0; i < 8; i++) storeJson('/big/' + i, 'x'.repeat(500000));
  assert.equal(peekJson('/big/0'), null);
  assert.equal(peekJson('/api/me'), 'first');
  setJsonCacheOwner('second');
  assert.equal(peekJson('/api/me'), null);
  assert.equal(peekJson('/big/7'), null);
});

test('expired profiles and denied responses cannot be replayed as stale data', async t => {
  setJsonCacheOwner('current');
  t.after(() => setJsonCacheOwner(null));
  let now = 100;
  t.mock.method(Date, 'now', () => now);
  storeJson('/api/users/u', 'old');
  now += 300000;
  assert.equal(peekJson('/api/users/u'), null);
  storeJson('/api/users/u', 'recent');
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }));
  assert.equal(await cachedJson('/api/users/u', { force: true }), null);
  assert.equal(peekJson('/api/users/u'), null);
});

test('invalidation and logout abort pending reads even when transport ignores abort', async t => {
  setJsonCacheOwner('a');
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, 'fetch', async (_: string, opts: RequestInit) => {
    signals.push(opts.signal!);
    return Response.json('late');
  });
  const a = cachedJson('/api/stats?a');
  invalidateJson('/api/stats');
  assert.equal(await a, null);
  const b = cachedJson('/api/users/u');
  setJsonCacheOwner(null);
  assert.equal(await b, null);
  assert.deepEqual(signals.map(signal => signal.aborted), [true, true]);
});

test('late responses cannot replace or evict the next account at the same URL', async t => {
  const url = '/api/ratings/mine';
  t.after(() => setJsonCacheOwner(null));
  const pending: Array<(r: Response) => void> = [];
  t.mock.method(globalThis, 'fetch', () => new Promise<Response>(resolve => pending.push(resolve)));
  for (const late of [Response.json('previous'), new Response(null, { status: 403 })]) {
    setJsonCacheOwner('first');
    const previous = cachedJson(url);
    setJsonCacheOwner('second');
    const current = cachedJson(url);
    pending.pop()!(Response.json('current'));
    assert.equal(await current, 'current');
    pending.pop()!(late);
    assert.equal(await previous, null);
    assert.equal(peekJson(url), 'current');
  }
});

test('complete pages preserve order across old ceilings and reject overflow or partial failures', async () => {
  const page = (n: number) => async (from: number, to: number) => ({
    data: Array.from({ length: Math.max(0, Math.min(to + 1, n) - from) }, (_, i) => i + from),
    error: null,
  });
  const result = await fetchCompleteRows(page(150001), 6);
  assert.equal(result.error, null);
  assert.equal(result.rows.length, 150001);
  assert.equal(result.rows[150000], 150000);
  // A correct total can still conceal a missing page replaced by a duplicate.
  let count = 0;
  assert.equal(await visitCompletePages(page(500000), rows => {
    for (const id of rows) assert.equal(id, count++);
  }, 8), null);
  assert.equal(count, 500000);
  assert.equal(await visitCompletePages(page(500001), () => {}, 8), 'history_too_large');
  const failed = await fetchCompleteRows(async (from, to) => from === 1000
    ? { data: null, error: { message: 'offline' } } : page(5000)(from, to), 3);
  assert.deepEqual(failed, { rows: [], error: 'page_failed' });
});

test('group activity selects only visible member ratings and preserves ties', () => {
  const r = (user_id: string, album_id: string) => ({ user_id, album_id, stars: 4, created_at: '2026-03-01' });
  const rows = [r('a', 'one'), r('b', 'two'), r('b', 'two'), r('c', 'outside')];
  const activity = groupActivity([...rows, r('b', 'private')], rows, '2026-01-01');
  assert.deepEqual(activity(['b', 'a', 'a']), { count: 4, coverAlbumIds: ['one', 'two'], recent: [rows[2], rows[1]] });
});
