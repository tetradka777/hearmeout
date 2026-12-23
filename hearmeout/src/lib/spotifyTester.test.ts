import test from 'node:test';
import assert from 'node:assert/strict';
import { spotifyTesterAllowed } from './spotifyTester';
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', c='33333333-3333-4333-8333-333333333333', d='44444444-4444-4444-8444-444444444444';
test('no configuration or empty and malformed IDs deny everyone',()=>{
  assert.equal(spotifyTesterAllowed(a, ''),false);
  assert.equal(spotifyTesterAllowed(a, a+',*'),false);
  assert.equal(spotifyTesterAllowed(a, a+','),false);
  assert.equal(spotifyTesterAllowed(a.toUpperCase(), 'invalid'),false);
});
test('only explicitly approved testers can connect and sync, maximum three',()=>{
  assert.equal(spotifyTesterAllowed(a, [a,b,c].join(',')),true);
  assert.equal(spotifyTesterAllowed(b, [a,b,c].join(', ')),true);
  assert.equal(spotifyTesterAllowed(d, [a,b,c].join(',')),false);
  assert.equal(spotifyTesterAllowed(a, [a,b,c,d].join(',')),false);
  assert.equal(spotifyTesterAllowed(c, [a,b].join(',')),false);
});
test('duplicates do not broaden membership and cannot exceed three tokens',()=>{
  assert.equal(spotifyTesterAllowed(a,[a,a,b].join(',')),true);
  assert.equal(spotifyTesterAllowed(c,[a,a,b].join(',')),false);
  assert.equal(spotifyTesterAllowed(a,[a,a,b,c].join(',')),false);
});

import { spotifyUserToken } from './spotifySync';
import type { SupabaseClient } from '@supabase/supabase-js';
test('unapproved token access stops before any database or provider operation',async()=>{
  const past=process.env.HMO_SPOTIFY_TESTER_IDS;
  process.env.HMO_SPOTIFY_TESTER_IDS=a;
  try {
    let calls=0;
    const fake={from(){calls++;throw new Error('unexpected database access')}} as unknown as SupabaseClient;
    await assert.rejects(spotifyUserToken(fake,d),/testers_only/);
    assert.equal(calls,0);
  } finally {
    if(past===undefined) delete process.env.HMO_SPOTIFY_TESTER_IDS;
    else process.env.HMO_SPOTIFY_TESTER_IDS=past;
  }
});
