import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustRating, pointerRating, ratingVisibility } from './ratingInput';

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
