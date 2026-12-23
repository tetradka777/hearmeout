import test from 'node:test';
import assert from 'node:assert/strict';
import { ratingVisibleTo, reviewTargetVisible, visibleGroupRatings, trackScoreVisible } from './privacyBoundary';
import { DEFAULT_PRIVACY } from './privacy';

const flags = { ...DEFAULT_PRIVACY, ratingsVisible: true, publicReviews: true };

test('only the owner can see their private score; other viewers need rating visibility', () => {
  assert.equal(ratingVisibleTo('owner', 'owner', true, DEFAULT_PRIVACY), true);
  assert.equal(ratingVisibleTo('viewer', 'owner', true, flags), false);
  assert.equal(ratingVisibleTo('viewer', 'owner', null, flags), false);
  assert.equal(ratingVisibleTo('viewer', 'owner', false, DEFAULT_PRIVACY), false);
  assert.equal(ratingVisibleTo('viewer', 'owner', false, flags), true);
});
test('review targets fail closed for absent or private rating even for a friend', () => {
  assert.equal(reviewTargetVisible(undefined, false, true, flags), false);
  assert.equal(reviewTargetVisible({ is_private: null, review: 'unknown privacy' }, false, true, flags), false);
  assert.equal(reviewTargetVisible({ is_private: true, review: 'secret' }, false, true, flags), false);
  assert.equal(reviewTargetVisible({ is_private: true, review: 'secret' }, true, false, flags), true);
  assert.equal(reviewTargetVisible({ is_private: false, review: '' }, false, false, flags), false);
  assert.equal(reviewTargetVisible({ is_private: false, review: 'public' }, false, false, flags), true);
  assert.equal(reviewTargetVisible({ is_private: false, review: '' }, false, true, flags), true);
  assert.equal(reviewTargetVisible({ is_private: false, review: 'nonpublic' }, false, true, DEFAULT_PRIVACY), false);
});
test('shared group data excludes private ratings even for the requesting member', () => {
  const rows = [
    { user_id: 'a', is_private: true, stars: 1 },
    { user_id: 'a', is_private: false, stars: 2 },
    { user_id: 'b', is_private: false, stars: 3 },
  ];
  assert.deepEqual(visibleGroupRatings(rows), rows.slice(1));
  assert.deepEqual(visibleGroupRatings([...rows, {user_id: 'c', is_private: null, stars: 4}]), rows.slice(1));
  assert.deepEqual(visibleGroupRatings(rows, new Set(['b'])), [rows[1]]);
});
import { allowedTargets } from './social';
import type { SupabaseClient } from '@supabase/supabase-js';

test('social authorization queries the specific rating and blocks access both directions', async () => {
  const viewer = '00000000-0000-0000-0000-000000000001';
  const owner = '00000000-0000-0000-0000-000000000002';
  const key = 'review:' + owner + ':record';
  const tables: Record<string, Record<string, unknown>[]> = {
    friendships: [{ user_id: viewer, friend_id: owner }],
    users: [{ id: owner, ratings_visible: true, public_reviews: true, share_live: true }],
    ratings: [{ user_id: owner, album_id: 'record', is_private: true, review: 'private' }],
    user_blocks: [],
  };
  const admin = {
    from(table: string) {
      let rows = [...(tables[table] || [])];
      const query = {
        select() { return query; },
        eq(key: string, value: unknown) { rows = rows.filter(r => r[key] === value); return query; },
        in(key: string, values: unknown[]) { rows = rows.filter(r => values.includes(r[key])); return query; },
        then(resolve: (result: { data: Record<string, unknown>[]; error: null }) => unknown) {
          return Promise.resolve(resolve({ data: rows, error: null }));
        },
      };
      return query;
    },
  } as unknown as SupabaseClient;
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), false);
  tables.ratings[0].is_private = false;
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), true);
  tables.ratings[0].review_visibility='friends';
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), false,'one direction is insufficient');
  tables.friendships.push({user_id:owner,friend_id:viewer});
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), true,'mutual accepted connection');
  tables.user_blocks.push({ user_id: owner, blocked_id: viewer });
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), false);
  tables.user_blocks = [{ user_id: viewer, blocked_id: owner }];
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), false);
  tables.user_blocks = [];
  tables.ratings = [];
  assert.equal((await allowedTargets(admin, viewer, [key])).has(key), false);
});
test('new track score is visible even under legacy hidden setting',()=>{
  assert.equal(trackScoreVisible(true,DEFAULT_PRIVACY),true);
  assert.equal(trackScoreVisible(null,DEFAULT_PRIVACY),false);
  assert.equal(trackScoreVisible(null,flags),true);
  assert.equal(trackScoreVisible(false,flags),false);
});

test('new scores public independently of legacy settings, review audience independent', () => {
  assert.equal(ratingVisibleTo('viewer','owner',false,DEFAULT_PRIVACY,'friends'),true);
  assert.equal(ratingVisibleTo('viewer','owner',true,flags,'public'),false);
  assert.equal(reviewTargetVisible({is_private:false,review:'secret',review_visibility:'friends'},false,false,flags),false);
  assert.equal(reviewTargetVisible({is_private:false,review:'secret',review_visibility:'friends'},false,true,DEFAULT_PRIVACY),true);
  assert.equal(reviewTargetVisible({is_private:false,review:'public',review_visibility:'public'},false,false,DEFAULT_PRIVACY),true);
});