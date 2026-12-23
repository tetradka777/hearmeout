import assert from 'node:assert/strict';
import test from 'node:test';

test('lazy profile tab intent is retained through slow first mount, consumed once and expires in memory', async () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const realNow = Date.now;
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true });
  let now = 1000;
  Date.now = () => now;
  try {
    const { PROFILE_TAB_EVENT, MATCH_FRIEND_EVENT, recentEvent, takeRecentEvent } = await import('./uiEvents');
    target.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'shelf' }));
    target.dispatchEvent(new CustomEvent(MATCH_FRIEND_EVENT, { detail: 'fake' }));
    now += 20_000;
    assert.equal(recentEvent(PROFILE_TAB_EVENT), 'shelf');
    assert.equal(recentEvent(MATCH_FRIEND_EVENT), undefined);
    assert.equal(takeRecentEvent(PROFILE_TAB_EVENT), 'shelf');
    assert.equal(takeRecentEvent(PROFILE_TAB_EVENT), undefined);
    target.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'shelf' }));
    now += 120_001;
    assert.equal(recentEvent(PROFILE_TAB_EVENT), undefined);
  } finally {
    Date.now = realNow;
    if (priorWindow) Object.defineProperty(globalThis, 'window', priorWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
