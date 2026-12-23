import test from 'node:test';
import assert from 'node:assert/strict';
import { validContentLength, trustedClientAddress } from './guard';
import { validRatingValue, albumRatingWrite, trackRatingWrite, reminderWrite, importUploadAllowed } from './securityInput';

test('body size guard rejects absent, negative, malformed and oversized length', () => {
  for(const length of [null,'','-1','1e2','NaN','50.5',' 2','2,2','65537']) assert.equal(validContentLength(length,65536),false);
  for(const length of ['0','5','65536']) assert.equal(validContentLength(length,65536),true);
});
test('client address comes from rightmost trusted proxy entry, invalid input shares fallback',()=>{
  assert.equal(trustedClientAddress('198.51.100.1, 203.0.113.7'),'203.0.113.7');
  assert.equal(trustedClientAddress('2001:db8::1'),'2001:db8::1');
  assert.equal(trustedClientAddress('198.51.100.1, garbage'),'unknown');
  assert.equal(trustedClientAddress(null),'unknown');
});
test('only legal decimal rating numbers are accepted; no string coercion',()=>{
  for(const n of [undefined,null,0,'4.5',false,NaN,Infinity,4.55,5.1]) assert.equal(validRatingValue(n),false);
  for(const n of [.1,2.1,4.6,5]) assert.equal(validRatingValue(n),true);
});
test('album rating has public score, explicit review audience, and no arbitrary fields',()=>{
  const body={albumId:'ok-computer',stars:4.6,review:' hello ',tags:[],reviewVisibility:'friends',user_id:'forged'};
  assert.deepEqual(albumRatingWrite(body),{albumId:'ok-computer',stars:4.6,review:'hello',tags:[],reviewVisibility:'friends',publishLegacy:false});
  assert.equal(albumRatingWrite({...body,reviewVisibility:undefined}),null);
  assert.equal(albumRatingWrite({...body,isPrivate:true}),null);
  assert.equal(albumRatingWrite({...body,albumId:'a'.repeat(65)}),null);
});
test('track mutation requires explicit null to remove, strict number and untruncated id',()=>{
  const body={albumId:'ok-computer',trackNumber:2,title:'track',stars:4.5,user_id:'forged'};
  assert.deepEqual(trackRatingWrite(body),{albumId:'ok-computer',trackNumber:2,title:'track',stars:4.5});
  assert.ok(trackRatingWrite({...body,stars:null}));
  for(const b of [{...body,stars:undefined},{...body,stars:'4.5'},{...body,trackNumber:'2'},{...body,albumId:'x'.repeat(65)}]) assert.equal(trackRatingWrite(b),null);
});
test('reminder cannot be cleared by a malformed or absent request body',()=>{
  const now=Date.parse('2026-01-01T00:00:00Z');
  assert.equal(reminderWrite(null,now),null);
  assert.equal(reminderWrite({},now),null);
  assert.equal(reminderWrite({remindAt:undefined},now),null);
  assert.deepEqual(reminderWrite({remindAt:null,every:null},now),{remindAt:null,every:null});
  assert.deepEqual(reminderWrite({remindAt:'2026-01-02T00:00:00Z',every:'day'},now),{remindAt:'2026-01-02T00:00:00.000Z',every:'day'});
  assert.equal(reminderWrite({remindAt:'2026-01-02T00:00:00Z',every:'bad'},now),null);
});

test('bulk import bounds count, aggregate and individual byte size before decoding',()=>{
  const mb=1024*1024;
  assert.ok(importUploadAllowed([40*mb,1*mb]));
  for(const sizes of [[],[41*mb],[30*mb,13*mb],Array(51).fill(1),[NaN],[0],[-1]]) assert.equal(importUploadAllowed(sizes),false);
});
test('password client fails closed when no public credential is configured or admin key is supplied',async t=>{
  const {supabasePasswordAuth}=await import('./supabaseAdmin');
  const oldPublic=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const oldAdmin=process.env.SUPABASE_SERVICE_ROLE_KEY;
  t.after(()=>{
    if(oldPublic===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY=oldPublic;
    if(oldAdmin===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldAdmin;
  });
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY='fake-test-admin-key';
  assert.throws(supabasePasswordAuth,/Public auth client configuration unavailable/);
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='fake-test-admin-key';
  assert.throws(supabasePasswordAuth,/Public auth client configuration unavailable/);
});