import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { shelfInput, shelfAlbumId, shelfReadAccess, shelfPage, shelfEntry, SHELF_PAGE_SIZE } from './albumShelf';

const OWNER = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const VIEWER = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('physical shelf accepts only album identity and a recognised format; aliases canonicalize', () => {
  assert.deepEqual(shelfInput({ albumId: 'ok-computer', format: 'vinyl' }), { albumId: 'ok-computer', format: 'vinyl' });
  assert.equal(shelfAlbumId('6dVIqQ8qmQ5GBnJ9shOYGE'), 'ok-computer');
  assert.equal(shelfAlbumId('michael-jackson-thriller'), 'thriller');
  assert.equal(shelfAlbumId('2ANVost0y2y52ema1E9xAZ'), 'thriller');
  for (const data of [{ albumId: 'ok-computer', format: 'digital' }, { albumId: 'bad/path', format: 'vinyl' },
    { albumId: 'ok-computer', format: 'vinyl', userId: VIEWER }, { albumId: 'ok-computer', format: 'vinyl', cover: 'https://other.invalid' }, null, []]) {
    assert.equal(shelfInput(data), null);
  }
  assert.equal(shelfAlbumId('unknown-slug'), null);
});
type Row = Record<string, unknown>;
function fake(tables: Record<string, Row[]>, errorTable = '') {
  return {
    from(table: string) {
      let rows = [...(tables[table] || [])];
      const q = {
        select() { return q; },
        eq(key: string, value: unknown) { rows = rows.filter(r => r[key] === value); return q; },
        order() { return q; },
        maybeSingle() { return Promise.resolve({ data: rows[0] ?? null, error: table === errorTable ? Error('fail') : null }); },
        range(start: number, end: number) { return Promise.resolve({ data: rows.slice(start,end+1), count: rows.length, error: table === errorTable ? Error('fail') : null }); },
      };
      return q;
    },
  } as unknown as SupabaseClient;
}
test('shelf read is fail-closed, respects open profile, mutual friendship, and either block direction', async () => {
  const tables = { users: [{ id: OWNER, is_open_profile: false }], friendships: [{ user_id: OWNER, friend_id: VIEWER }], user_blocks: [] as Row[] };
  assert.equal(await shelfReadAccess(fake(tables), OWNER, OWNER), true);
  assert.equal(await shelfReadAccess(fake(tables), VIEWER, OWNER), false);
  assert.equal(await shelfReadAccess(fake(tables), null, OWNER), false);
  tables.friendships.push({ user_id: VIEWER, friend_id: OWNER });
  assert.equal(await shelfReadAccess(fake(tables), VIEWER, OWNER), true);
  tables.user_blocks.push({ user_id: VIEWER, blocked_id: OWNER });
  assert.equal(await shelfReadAccess(fake(tables), VIEWER, OWNER), false);
  tables.user_blocks[0] = { user_id: OWNER, blocked_id: VIEWER };
  assert.equal(await shelfReadAccess(fake(tables), VIEWER, OWNER), false);
  tables.user_blocks = [];
  tables.friendships = [];
  tables.users[0].is_open_profile = true;
  assert.equal(await shelfReadAccess(fake(tables), VIEWER, OWNER), true);
  assert.equal(await shelfReadAccess(fake(tables), null, OWNER), true);
  await assert.rejects(shelfReadAccess(fake(tables,'user_blocks'), VIEWER, OWNER), /shelf_read_failed/);
  await assert.rejects(shelfReadAccess(fake(tables,'users'), null, OWNER), /shelf_read_failed/);
});
test('shelf paging filters by exact owner; response never includes owner identity or fields beyond music', async () => {
  const row = { user_id: OWNER, album_id: 'ok-computer', album_title: 'OK Computer', artist: 'Radiohead', cover_url: 'https://i.scdn.co/image/a', format: 'vinyl', created_at: '2026-01-01', secret: 'private' };
  const page = await shelfPage(fake({ album_shelf: [...Array.from({ length: SHELF_PAGE_SIZE + 1 }, (_, n) => ({...row, album_id: 'album-'+n})), {...row, user_id: VIEWER}] }), OWNER, 0);
  assert.equal(page.items.length, SHELF_PAGE_SIZE);
  assert.equal(page.total, SHELF_PAGE_SIZE + 1);
  assert.equal(page.next, SHELF_PAGE_SIZE);
  assert.deepEqual(shelfEntry(row), { albumId: 'ok-computer', title: 'OK Computer', artist: 'Radiohead', cover: 'https://i.scdn.co/image/a', format: 'vinyl', createdAt: '2026-01-01' });
  assert.doesNotMatch(JSON.stringify(page), /private|aaaaaaaa|bbbbbbbb/);
  await assert.rejects(shelfPage(fake({}, 'album_shelf'), OWNER, 0), /shelf_read_failed/);
});
