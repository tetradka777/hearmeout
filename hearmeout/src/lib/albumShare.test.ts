import test from 'node:test';
import assert from 'node:assert/strict';
import { SHARE_TARGET_LIMIT, selectShareTargets, planAlbumShare, readShareReceipt } from './albumShare';

test('recipient selection never silently truncates a valid share', () => {
  const ids = Array.from({ length: SHARE_TARGET_LIMIT }, (_, i) => String(i));
  assert.deepEqual(selectShareTargets(ids, 'overflow'), ids);
  assert.deepEqual(selectShareTargets(ids, '0'), ids.slice(1));
  assert.deepEqual(selectShareTargets(['x'], 'y'), ['x', 'y']);
});

test('retrying a previously sent album does not use up the share quota', () => {
  const recent = Array.from({ length: 40 }, (_, i) => ({ user_id: String(i), payload: { albumId: 'album' } }));
  assert.deepEqual(planAlbumShare(['0','1'], new Set(['0','1']), 'album', recent), { targets: [], already: 2, tooMany: false });
  assert.equal(planAlbumShare(['new'], new Set(['new']), 'album', recent).tooMany, true);
});

test('a mixed selection reports only new actual targets and removes duplicates or former friends', () => {
  assert.deepEqual(planAlbumShare(['a','a','b','old'], new Set(['a','b']), 'album', [{ user_id: 'a', payload: { albumId: 'album' } }]), { targets: ['b'], already: 1, tooMany: false });
});

test('a malformed success receipt cannot claim it was already sent', () => {
  assert.equal(readShareReceipt({}, 1), null);
  assert.equal(readShareReceipt({sent: 0}, 1), null);
  assert.equal(readShareReceipt({sent: 0, already: 1}, 1), 'already');
  assert.equal(readShareReceipt({sent: 1}, 1), 1);
  assert.equal(readShareReceipt({sent: 2}, 1), null);
});
