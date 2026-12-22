import test from 'node:test';
import assert from 'node:assert/strict';
import { launchPhase, revealDuration } from './launchQuality';

test('initial startup shows only mark until committed destination is ready', () => {
  assert.equal(launchPhase({auth:'loading', committed:false, finished:false, online:true, slow:false}), 'mark');
  assert.equal(launchPhase({auth:'ready', committed:false, finished:false, online:true, slow:false}), 'mark');
  assert.equal(launchPhase({auth:'ready', committed:true, finished:false, online:true, slow:false}), 'reveal');
  assert.equal(launchPhase({auth:'ready', committed:true, finished:true, online:true, slow:false}), 'hidden');
});
test('offline and errors take priority over an unfinished launch; recovery is actionable', () => {
  assert.equal(launchPhase({auth:'loading', committed:false, finished:false, online:false, slow:false}), 'offline');
  assert.equal(launchPhase({auth:'loading', committed:false, finished:false, online:true, slow:true}), 'waiting');
  assert.equal(launchPhase({auth:'error', committed:false, finished:false, online:true, slow:false}), 'error');
  assert.equal(launchPhase({auth:'error', committed:false, finished:false, online:false, slow:false}), 'offline');
});
test('signed-out and review destinations reveal when mounted, not before', () => {
  for (const auth of ['anonymous','pending'] as const) {
    assert.equal(launchPhase({auth, committed:false, finished:false, online:true, slow:false}), 'mark');
    assert.equal(launchPhase({auth, committed:true, finished:false, online:true, slow:false}), 'reveal');
  }
});
test('reduced motion is not delayed; normal reveal is brief and bounded', () => {
  assert.equal(revealDuration(true),0);
  assert.ok(revealDuration(false) >= 300 && revealDuration(false) <= 750);
});
