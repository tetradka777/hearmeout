import test from 'node:test';
import assert from 'node:assert/strict';
import { MusicEventCache } from './musicEventCache';
test('concurrent event queries coalesce and expired entries never survive upstream failure',async()=>{
  let now=0,calls=0;
  const cache=new MusicEventCache(100000,()=>now);
  const load=async()=>++calls;
  assert.deepEqual(await Promise.all([cache.read('event',1000,load),cache.read('event',1000,load)]),[1,1]);
  now=999;assert.equal(await cache.read('event',1000,load),1);
  now=1001;await assert.rejects(cache.read('event',1000,async()=>{throw new Error('offline')}),/offline/);
  assert.equal(await cache.read('event',1000,load),2);
});
test('oversized event data never enters the memory cache',async()=>{
  let calls=0;const cache=new MusicEventCache(10);
  const load=async()=>{calls++;return 'long data that cannot fit';};
  await cache.read('a',1000,load);await cache.read('a',1000,load);
  assert.equal(calls,2);
});
