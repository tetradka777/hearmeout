import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readMeDisplayProfile } from './meProfileRows';
import { mergeMeDetails } from './meBootstrap';
import type { Me } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

test('bootstrap uses only authenticated shared rows, no expensive profile queries', async () => {
  const admin = { from: () => { throw Error('heavy read'); } } as unknown as SupabaseClient;
  const profile = await readMeDisplayProfile(admin, 'owner', {
    user: Promise.resolve({ data: { id: 'owner', name: 'Owner', handle: '@owner', avatar_url: null, created_at: '2026-01-01' }, error: null }),
    isOpenProfile: Promise.resolve(false), pinnedAlbums: Promise.resolve(['album']), friends: Promise.resolve([]),
  }, true);
  assert.equal(profile?.id, 'owner');
  assert.deepEqual(profile?.top4Albums, ['album']);
  assert.deepEqual(profile?.genres, []);
});
test('details never replace fresh account settings or another account', () => {
  const current = { id: 'a', language: 'fr', pinnedAlbums: ['new'], profileDetailsStatus: 'loading' } as Me;
  const full = { id: 'a', language: 'en', pinnedAlbums: ['old'], top4Albums: ['old'], stats: { ratings: 3, avg: 9, reviews: 1 } } as Me;
  const result = mergeMeDetails(current, full);
  assert.equal(result?.language, 'fr');
  assert.deepEqual(result?.top4Albums, ['new']);
  assert.equal(result?.stats.ratings, 3);
  assert.equal(result?.profileDetailsStatus, undefined);
  assert.equal(mergeMeDetails(current, {...full, id: 'other'}), current);
});