import test from 'node:test';
import assert from 'node:assert/strict';
import { decideAxis, sheetTravel, shouldDismissSheet, shouldSwitchTrack, tabRevealDelta, allowFeedback } from './motionQuality';

test('axis locks only after intentional movement and favors native vertical scroll', () => {
  assert.equal(decideAxis(4,4),null);
  assert.equal(decideAxis(12,9),'x');
  assert.equal(decideAxis(10,11),'y');
});
test('sheet follows down, never pulls above rest and resists exaggerated displacement', () => {
  assert.equal(sheetTravel(-25),0);
  assert.equal(sheetTravel(56),56);
  assert.ok(sheetTravel(600)<220);
});
test('sheet dismisses only a vertical steady drag or a legitimate quick flick', () => {
  assert.equal(shouldDismissSheet(10,90,300),true);
  assert.equal(shouldDismissSheet(5,35,70),true);
  assert.equal(shouldDismissSheet(50,60,90),false);
  assert.equal(shouldDismissSheet(1,20,45),false);
});
test('mini player ignores small or slow movements, accepts deliberate horizontal gestures', () => {
  assert.equal(shouldSwitchTrack(12,15),false);
  assert.equal(shouldSwitchTrack(30,60),true);
  assert.equal(shouldSwitchTrack(-60,800),true);
  assert.equal(shouldSwitchTrack(30,400),false);
});
test('tab reveal is minimal on each side and does not jump to the beginning', () => {
  assert.equal(tabRevealDelta(100,300,120,180),0);
  assert.equal(tabRevealDelta(100,300,263,340),50);
  assert.equal(tabRevealDelta(100,300,80,150),-30);
  assert.equal(tabRevealDelta(100,300,80,340),-30);
});
test('haptic feedback honors motion preference and suppresses rapid repeated taps', () => {
  assert.equal(allowFeedback(true,100,0),false);
  assert.equal(allowFeedback(false,100,70),false);
  assert.equal(allowFeedback(false,250,70),true);
});
