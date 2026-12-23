import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { albumSummary, clearAlbumSummary } from './albumSummary';

type Read = { path: string; select: string | null; visibility: string | null; score: string | null; order: string | null; offset: number; limit: number };
function database(t: TestContext, reply: (read: Read, n: number) => Response | Promise<Response>) {
  clearAlbumSummary();
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://album-summary-test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-key';
  t.after(() => {
    clearAlbumSummary();
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  });
  const calls: Read[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.origin, 'https://album-summary-test.invalid');
    const read = {
      path: url.pathname, select: url.searchParams.get('select'),
      visibility: url.searchParams.get('is_private'), score: url.searchParams.get('stars'), order: url.searchParams.get('order'),
      offset: Number(url.searchParams.get('offset')), limit: Number(url.searchParams.get('limit')),
    };
    calls.push(read);
    return reply(read, calls.length);
  });
  return calls;
}

test('the aggregate reads only explicit public ratings and defensively rejects other rows', async t => {
  const calls = database(t, read => Response.json(read.path === '/rest/v1/ratings' ? [
    { album_id: 'beta', stars: 4.1, is_private: false },
    { album_id: 'alpha', stars: 0, is_private: false },
    { album_id: 'beta', stars: 4.2, is_private: false },
    { album_id: 'beta', stars: 1, is_private: true },
    { album_id: 'private-only', stars: 1, is_private: true },
    { album_id: 'unknown-visibility', stars: 5, is_private: null },
    { album_id: 'missing-visibility', stars: 3 },
    { album_id: 'no-score', stars: null, is_private: false },
  ] : [{ album_id: 'private-only', avg_stars: 1, ratings_count: 1 }]));
  assert.deepEqual(await albumSummary(), [
    { album_id: 'alpha', avg_stars: 0, ratings_count: 1 },
    { album_id: 'beta', avg_stars: 4.15, ratings_count: 2 },
  ]);
  assert.deepEqual(calls, [{ path: '/rest/v1/ratings', select: 'album_id,stars,is_private', visibility: 'eq.false', score: 'not.is.null', order: 'id.asc', offset: 0, limit: 1000 }]);
});

test('a later page contributes to the same album count and no partial result is published after a page error', async t => {
  let failing = true;
  const calls = database(t, ({ offset }) => {
    if (offset === 0) return Response.json(Array.from({ length: 1000 }, () => ({ album_id: 'x', stars: 3, is_private: false })));
    if (offset === 1000) return failing ? new Response(null, { status: 400 }) : Response.json([{ album_id: 'x', stars: 4, is_private: false }]);
    return Response.json([]);
  });
  await assert.rejects(albumSummary());
  failing = false;
  assert.deepEqual(await albumSummary(), [{ album_id: 'x', avg_stars: 3, ratings_count: 1001 }]);
  assert.ok(calls.filter(read => read.offset === 0).length === 2);
  assert.ok(calls.filter(read => read.offset === 1000).length === 2);
});

test('an invalidated scan never repopulates cache or delivers old aggregates to existing waiters', async t => {
  let notifyStarted!: () => void;
  let finishOld!: (response: Response) => void;
  const started = new Promise<void>(resolve => { notifyStarted = resolve; });
  const hold = new Promise<Response>(resolve => { finishOld = resolve; });
  const row = (star: number) => ({ album_id: 'x', stars: star, is_private: false });
  const old = [{ ...row(1), avg_stars: 1, ratings_count: 1 }];
  const current = [{ album_id: 'x', avg_stars: 4, ratings_count: 1 }];
  const calls = database(t, (_read, n) => {
    if (n === 1) { notifyStarted(); return hold; }
    return Response.json([row(4)]);
  });
  const before = albumSummary();
  await started;
  clearAlbumSummary();
  const after = albumSummary();
  finishOld(Response.json(old));
  assert.deepEqual(await Promise.all([before, after]), [current, current]);
  assert.deepEqual(await albumSummary(), current);
  assert.equal(calls.length, 2);
});

test('continued invalidation fails closed after a bounded number of reads', async t => {
  const calls = database(t, () => {
    clearAlbumSummary();
    return Response.json([{ album_id: 'x', stars: 1, is_private: false }]);
  });
  await assert.rejects(albumSummary());
  assert.equal(calls.length, 3);
});


test('a synchronous database configuration failure does not poison the next read', async t => {
  const calls = database(t, () => Response.json([{ album_id: 'x', stars: 3, is_private: false }]));
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-url';
  await assert.rejects(albumSummary());
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://album-summary-test.invalid';
  assert.deepEqual(await albumSummary(), [{ album_id: 'x', avg_stars: 3, ratings_count: 1 }]);
  assert.equal(calls.length, 1);
});

test('the route sends no-store for success and failure while the server reuses a fresh summary', async t => {
  let failing = false;
  const calls = database(t, () => failing ? new Response(null, { status: 400 })
    : Response.json([{ album_id: 'x', stars: 3, is_private: false }]));
  const { GET } = await import('../app/api/albums/summary/route');
  for (let i = 0; i < 2; i++) {
    const response = await GET();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await response.json(), [{ album_id: 'x', avg_stars: 3, ratings_count: 1 }]);
  }
  assert.equal(calls.length, 1);
  failing = true;
  clearAlbumSummary();
  const response = await GET();
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
});
