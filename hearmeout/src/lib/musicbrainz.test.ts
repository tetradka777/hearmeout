import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLibrary } from './musicbrainz';

test('partial search keeps matches and only retries the unavailable source', async t => {
  let artists = 0, releases = 0;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('/artist/')) {
      artists++;
      return Response.json({ artists: [{ name: 'daine', id: '1' }] });
    }
    releases++;
    if (releases === 1) return new Response(null, { status: 403 });
    return Response.json({ 'release-groups': [{ title: 'example', id: '2' }] });
  });
  const result = await searchLibrary('daine');
  assert.equal(result.partial, true);
  assert.equal(result.artists[0].name, 'daine');
  const retry = await searchLibrary(' DAINE ');
  assert.equal(retry.partial, false);
  assert.equal(retry.groups[0].title, 'example');
  await searchLibrary('daine');
  assert.deepEqual([artists, releases], [1, 2]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(searchLibrary('cancelled', controller.signal), { name: 'AbortError' });
  assert.deepEqual([artists, releases], [1, 2]);
});
