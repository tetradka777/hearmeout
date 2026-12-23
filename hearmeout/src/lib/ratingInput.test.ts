import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustRating, pointerRating, ratingVisibility, validRatingHistory, shouldApplyRatingPointer } from './ratingInput';

test('rating nudges are precise in tenths, start from unset and clamp to legal range', () => {
  assert.equal(adjustRating(0, 1), 0.1);
  assert.equal(adjustRating(4.2, 1), 4.3);
  assert.equal(adjustRating(4.2, -1), 4.1);
  assert.equal(adjustRating(0.1, -1), 0.1);
  assert.equal(adjustRating(5, 1), 5);
});
test('pointer position converts to bounded tenths including drag beyond either endpoint', () => {
  assert.equal(pointerRating(-15, 0, 200), 0.1);
  assert.equal(pointerRating(100, 0, 200), 2.5);
  assert.equal(pointerRating(250, 0, 200), 5);
});
test('editing a private rating defaults to private and a new rating defaults to public', () => {
  assert.equal(ratingVisibility({isPrivate:true}), true);
  assert.equal(ratingVisibility({isPrivate:false}), false);
  assert.equal(ratingVisibility(undefined), false);
});

test('only a complete history can seed a replacement score and privacy setting', () => {
  const item = { albumId: 'album', stars: 4.7, review: null, isPrivate: true, tags: [], createdAt: '2026-01-01' };
  assert.ok(validRatingHistory([]));
  assert.ok(validRatingHistory([item, { ...item, isPrivate: false }]));
  for (const bad of [null, {}, [null], [item, { ...item, isPrivate: undefined }], [{ ...item, tags: {} }], [{ ...item, review: undefined }]]) {
    assert.equal(validRatingHistory(bad), false);
  }
});

test('touch rating preserves vertical scrolling and commits a deliberate tap or horizontal drag', () => {
  assert.equal(shouldApplyRatingPointer('touch', null, false), false);
  assert.equal(shouldApplyRatingPointer('touch', 'y', true), false);
  assert.equal(shouldApplyRatingPointer('touch', 'x', false), true);
  assert.equal(shouldApplyRatingPointer('touch', null, true), true);
  assert.equal(shouldApplyRatingPointer('mouse', null, false), true);
});
