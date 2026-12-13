import test from 'node:test';
import assert from 'node:assert/strict';
import { createArtworkColorCache } from './artworkColorCache';

test('colour sampling limits parallel work and shares queued requests', async () => {
  const starts: string[] = [];
  const finish = new Map<string, (color: string) => void>();
  const getColor = createArtworkColorCache(url => new Promise<string>(resolve => {
    starts.push(url);
    finish.set(url, resolve);
  }), { limit: 2 });

  const a = getColor('a');
  const b = getColor('b');
  const c = getColor('c');
  assert.equal(getColor('c'), c);
  await Promise.resolve();
  assert.deepEqual(starts, ['a', 'b']);
  finish.get('a')!('#333333');
  await a;
  await Promise.resolve();
  assert.deepEqual(starts, ['a', 'b', 'c']);
  finish.get('b')!('#666666');
  finish.get('c')!('#999999');
  await Promise.all([b, c]);
});

test('failed samples retry after a pause and the settled cache stays bounded', async () => {
  const starts: string[] = [];
  let timestamp = 0;
  const getColor = createArtworkColorCache(async url => {
    starts.push(url);
    if (url === 'a' && timestamp < 5) throw Error('temporary error');
    return '#333333';
  }, { capacity: 2, retryMs: 5, now: () => timestamp });
  assert.equal(await getColor('a'), null);
  assert.equal(await getColor('a'), null);
  timestamp = 5;
  assert.equal(await getColor('a'), '#333333');
  await getColor('b');
  await getColor('c');
  await getColor('a');
  assert.deepEqual(starts, ['a', 'a', 'b', 'c', 'a']);
});
