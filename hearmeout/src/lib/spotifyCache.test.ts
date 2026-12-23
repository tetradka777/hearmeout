import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { peekSpotifyCacheMany, withSpotifyCache } from './spotifyCache';

function cacheBackend(t: TestContext, batch: () => Response) {
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://spotify-batch-test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';
  t.after(() => {
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  });
  const calls = { batch: 0, single: 0, writes: 0 };
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.origin + url.pathname, 'https://spotify-batch-test.invalid/rest/v1/spotify_cache');
    if (init?.method === 'POST') {
      calls.writes++;
      return new Response(null, { status: 201 });
    }
    const filter = url.searchParams.get('key');
    if (filter?.startsWith('in.')) { calls.batch++; return batch(); }
    assert.ok(filter?.startsWith('eq.'));
    calls.single++;
    return Response.json([{ payload: 'persistent value', expires_at: '2099-01-01T00:00:00Z' }]);
  });
  return calls;
}

test('a 60-album cold shelf reads the durable cache once, not once per miss', async (t) => {
  const calls = cacheBackend(t, () => Response.json([], { headers: { 'Content-Range': '*/0' } }));
  const keys = Array.from({ length: 60 }, (_, i) => `album:cold-${i}`);
  const missed = new Set<string>();
  const initial = await peekSpotifyCacheMany<string>(keys, missed);
  assert.equal(initial.size, 0);
  const albums = await Promise.all(keys.map(key =>
    withSpotifyCache(key, 60, async () => `fresh:${key}`, undefined, { confirmedMissing: missed })
  ));
  assert.equal(calls.single, 0);
  assert.equal(calls.batch, 1);
  assert.equal(calls.writes, 60);
  assert.deepEqual(albums, keys.map(key => `fresh:${key}`));
});

test('a failed batch does not mark its cache keys as missing', async (t) => {
  const calls = cacheBackend(t, () => new Response(null, { status: 500 }));
  const key = 'album:batch-error';
  const missed = new Set<string>();
  await peekSpotifyCacheMany([key], missed);
  const result = await withSpotifyCache(key, 60, async () => 'should not load', undefined, { confirmedMissing: missed });
  assert.equal(result, 'persistent value');
  assert.equal(calls.single, 1);
  assert.equal(calls.writes, 0);
});

test('a cache warm between lookup and use wins over the previous miss', async (t) => {
  const calls = cacheBackend(t, () => Response.json([], { headers: { 'Content-Range': '*/0' } }));
  const key = 'album:raced';
  const missed = new Set<string>();
  await peekSpotifyCacheMany([key], missed);
  const earlier = await withSpotifyCache(key, 60, async () => 'should not load');
  const later = await withSpotifyCache(key, 60, async () => 'should not load', undefined, { confirmedMissing: missed });
  assert.equal(earlier, 'persistent value');
  assert.equal(later, earlier);
  assert.equal(calls.single, 1);
  assert.equal(calls.writes, 0);
});

test('a truncated batch does not mark unreturned keys as missing', async (t) => {
  const calls = cacheBackend(t, () => Response.json([
    { key: 'album:batch-present', payload: 'batch value', expires_at: '2099-01-01T00:00:00Z' },
  ], { headers: { 'Content-Range': '0-0/2' } }));
  const key = 'album:batch-truncated';
  const missed = new Set<string>();
  const known = await peekSpotifyCacheMany([key, 'album:batch-present'], missed);
  assert.equal(known.get('album:batch-present')?.payload, 'batch value');
  const result = await withSpotifyCache(key, 60, async () => 'should not load', undefined, { confirmedMissing: missed });
  assert.equal(result, 'persistent value');
  assert.equal(calls.single, 1);
  assert.equal(calls.writes, 0);
});
