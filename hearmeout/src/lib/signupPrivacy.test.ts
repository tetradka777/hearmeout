import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRIVACY, SIGNUP_PRIVACY, fetchPrivacy } from './privacy';
import { ratingVisibility } from './ratingInput';

test('new profiles are public and searchable with public reviews, without sharing listening or rating history', () => {
  assert.deepEqual(SIGNUP_PRIVACY, {
    is_open_profile: true, discoverable: true, public_reviews: true,
    ratings_visible: false, share_live: false,
  });
  assert.equal(ratingVisibility(undefined), false);
  assert.equal(ratingVisibility({ isPrivate: true }), true);
});

test('public signup defaults never substitute for missing or disabled review preferences', async () => {
  const rows = [
    { id: 'new', ...SIGNUP_PRIVACY },
    { id: 'private', public_reviews: false },
    { id: 'legacy', public_reviews: null },
  ];
  const admin = { from: () => ({ select: () => ({ in: async () => ({ data: rows }) }) }) };
  const flags = await fetchPrivacy(admin as unknown as Parameters<typeof fetchPrivacy>[0], [...rows.map(r => r.id), 'missing']);
  assert.deepEqual(flags.get('new'), { publicReviews: true, ratingsVisible: false, shareLive: false });
  for (const id of ['private', 'legacy', 'missing']) {
    assert.equal((flags.get(id) ?? DEFAULT_PRIVACY).publicReviews, false);
  }
});
