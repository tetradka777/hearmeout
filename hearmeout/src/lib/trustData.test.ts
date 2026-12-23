import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { exportTrustData, parseTrustAction } from './trustData';

const a = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const b = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('trust rejects self-block, identity overrides and unsupported requests', () => {
  for (const payload of [
    { action: 'block', userId: a.toUpperCase() },
    { action: 'unblock', userId: 'invalid' },
    { action: 'export', userId: b },
    { action: 'request', userId: b, kind: 'erase', details: 'please remove my profile' },
    { action: 'report', kind: 'user', details: 'too short' },
    { action: 'report', kind: 'user', details: 'a'.repeat(3001) },
    { action: 'report', kind: 'user', details: 'test complaint', status: 'actioned' },
    { action: 'request', kind: 'content', details: 'test complaint' },
    { action: 'request', kind: 'restricted', details: 'test complaint' },
    null, [], {}, 'export',
  ]) assert.equal(parseTrustAction(payload, a), null);
});

test('trust accepts separate rights requests, complaints and user blocks', () => {
  assert.deepEqual(parseTrustAction({ action: 'block', userId: b.toUpperCase() }, a), { action: 'block', userId: b });
  assert.deepEqual(parseTrustAction({ action: 'request', kind: 'access', details: '  my access request  ' }, a),
    { action: 'request', kind: 'access', details: 'my access request', userId: null });
  assert.deepEqual(parseTrustAction({ action: 'report', kind: 'copyright', details: 'a copyright report', userId: b }, a),
    { action: 'report', kind: 'copyright', details: 'a copyright report', userId: b });
});

function fakeDatabase(mixed = false) {
  const rows: Record<string, Record<string, string>[]> = {
    users: [{ id: a, name: 'first', invite_code: 'secret' }, { id: b, name: 'second' }],
    ratings: Array.from({ length: 501 }, (_, i) => ({ user_id: a, review: 'review ' + i })),
    connections: [{ user_id: a, provider: 'spotify', access_token: 'secret', refresh_token: 'secret' }],
    diary_entries: [{ user_id: a, note: 'my diary' }, { user_id: b, note: 'other diary' }],
    album_shelf: [{ user_id: a, album_id: 'my vinyl', format: 'vinyl' }, { user_id: b, album_id: 'other CD', format: 'cd' }],
    album_swaps: [{ user_a: a, user_b: b, note_a: 'my gift', note_b: 'other gift' }],
  };
  return {
    from(table: string) {
      return {
        select(fields: string) {
          assert.doesNotMatch(fields, /\*|token|password|invite_code/);
          return this;
        },
        eq(key: string, value: string) {
          return {
            order() { return this; },
            range(start: number, end: number) {
              return { data: (rows[table] || []).filter(r => mixed || r[key] === value).slice(start, end + 1), error: null };
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient;
}

test('export isolates both sides of swaps and private diary, paginates, excludes secrets', async () => {
  const db = fakeDatabase();
  const first = await exportTrustData(db, a);
  const second = await exportTrustData(db, b);
  assert.equal(first.data.ratings.length, 501);
  assert.equal(second.data.ratings.length, 0);
  assert.equal(first.data.diary_entries[0].note, 'my diary');
  assert.equal(first.data.album_shelf[0].album_id, 'my vinyl');
  assert.equal(second.data.album_shelf[0].album_id, 'other CD');
  assert.doesNotMatch(JSON.stringify(first), /other CD/);
  assert.equal(second.data.diary_entries[0].note, 'other diary');
  assert.equal(first.data.album_swaps[0].note_a, 'my gift');
  assert.equal(second.data.album_swaps[0].note_b, 'other gift');
  assert.doesNotMatch(JSON.stringify(first), /secret|other diary|other gift|second/);
  assert.doesNotMatch(JSON.stringify(second), /secret|my diary|my gift|first/);
  await assert.rejects(exportTrustData(db, ''), /invalid_session/);
  await assert.rejects(exportTrustData(fakeDatabase(true), a), /wrong_owner/);
});
