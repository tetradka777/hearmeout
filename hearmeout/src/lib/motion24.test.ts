import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceMotionRoute, scheduleDismiss } from './motion24';

test('route motion toggles only on identity changes, including same-component albums and back', () => {
  const a = { key: 'catalog', variant: 'a' as const };
  assert.equal(advanceMotionRoute(a, 'catalog'), a);
  const b = advanceMotionRoute(a, 'rate:album-1');
  assert.deepEqual(b, { key: 'rate:album-1', variant: 'b' });
  assert.deepEqual(advanceMotionRoute(b, 'rate:album-2'), { key: 'rate:album-2', variant: 'a' });
  assert.deepEqual(advanceMotionRoute(b, 'catalog'), { key: 'catalog', variant: 'a' });
});

test('dismiss on reduced motion runs immediately without creating a timer', () => {
  let calls = 0;
  const cancel = scheduleDismiss(false, () => { calls++; }, () => { throw Error('timer not needed'); });
  assert.equal(calls, 1);
  cancel();
  assert.equal(calls, 1);
});

test('animated dismiss invokes close once and cancellation drops pending actions', () => {
  let calls = 0;
  let fire: () => void = () => {};
  let clears = 0;
  const schedule = (fn: () => void, ms: number) => {
    assert.equal(ms, 180);
    fire = fn;
    return () => { clears++; };
  };
  const cancel = scheduleDismiss(true, () => { calls++; }, schedule);
  fire(); fire(); cancel();
  assert.equal(calls, 1);
  assert.equal(clears, 1);
  const cancelPending = scheduleDismiss(true, () => { calls++; }, schedule);
  cancelPending(); fire();
  assert.equal(calls, 1);
  assert.equal(clears, 2);
});
