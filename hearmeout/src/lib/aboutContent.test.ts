import test from 'node:test';
import assert from 'node:assert/strict';
import { aboutAccessStatus, aboutFeatures } from './aboutContent';

test('public product page explains paused access until both launch gates are satisfied', () => {
  assert.match(aboutAccessStatus(false, false), /registration is paused/i);
  assert.match(aboutAccessStatus(true, false), /registration is paused/i);
  assert.match(aboutAccessStatus(false, true), /registration is paused/i);
  assert.doesNotMatch(aboutAccessStatus(true, true), /registration is paused/i);
});
test('public product content presents the actual product, not invented user statistics or streaming guarantees', () => {
  assert.equal(aboutFeatures.length, 4);
  assert(aboutFeatures.some(x => /ratings|score/i.test(x.body)));
  assert(aboutFeatures.some(x => /friends/i.test(x.body)));
  assert(!aboutFeatures.some(x => /\b(million users|unlimited streaming|verified reviews|guaranteed)\b/i.test(x.body)));
});
