import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from './rateLimit';

test('attempts are reserved synchronously and capped before async login',()=>{
  let now=0;
  const limiter=createRateLimiter(10,()=>now);
  assert.equal(limiter.take('a',2,100),true);
  assert.equal(limiter.take('a',2,100),true);
  assert.equal(limiter.take('a',2,100),false);
  now=100;
  assert.equal(limiter.take('a',2,100),true);
});
test('a short window cannot purge another active longer-window bucket',()=>{
  let now=0;
  const limiter=createRateLimiter(2,()=>now);
  assert.ok(limiter.take('long',1,1000));
  assert.ok(limiter.take('short',1,20));
  now=21;
  assert.ok(limiter.take('new',1,20));
  assert.equal(limiter.take('long',1,1000),false);
});
test('bounded map refuses new buckets rather than evicting active security limits',()=>{
  const limiter=createRateLimiter(1,()=>5);
  assert.ok(limiter.take('active',1,100));
  assert.equal(limiter.take('overflow',1,100),false);
  assert.equal(limiter.take('active',1,100),false);
});
