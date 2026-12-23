import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeTrackWrite } from './trackScoreWrites';

test('a later clear waits for an in-flight score, so it wins', async () => {
  const calls: string[] = [];
  let release!: () => void;
  const first = serializeTrackWrite('test:album:1', async () => {
    calls.push('score started'); await new Promise<void>(r => { release = r; }); calls.push('score saved');
  });
  const second = serializeTrackWrite('test:album:1', async () => { calls.push('cleared'); });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, ['score started']);
  release(); await Promise.all([first,second]);
  assert.deepEqual(calls,['score started','score saved','cleared']);
});

test('one failed track write does not block the next retry or unrelated track', async () => {
  const calls: string[] = [];
  const first = serializeTrackWrite('test:album:2', async()=> { throw Error('offline'); });
  const second = serializeTrackWrite('test:album:2', async()=> { calls.push('retry'); return 3; });
  const independent = serializeTrackWrite('test:album:3', async()=> { calls.push('other'); return 4; });
  await assert.rejects(first);
  assert.equal(await second,3); assert.equal(await independent,4);
  assert.deepEqual(calls.sort(), ['other','retry']);
});
