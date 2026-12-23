import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQueueSkips, unratedQueue } from './rateQueueState';

test('malformed local skip state never breaks the queue', () => {
  for (const raw of [null, '{}', '123', 'null', 'wrong']) assert.deepEqual(parseQueueSkips(raw), []);
  assert.deepEqual(parseQueueSkips('["a",null,"b","a",12]'), ['a','b']);
});

test('queue excludes already rated catalog and provider aliases, skips and completed writes', () => {
  const queue = ['a','sp-a','b','c','d'].map(albumId => ({ albumId, plays: 1 }));
  assert.deepEqual(unratedQueue(queue, [{ albumId: 'a' }], [{id:'a',spotifyId:'sp-a'}], ['b'], ['c']), [queue[4]]);
});
