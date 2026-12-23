import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchDeezerArtistPhoto, fetchTrackPreview } from './deezer';
import { setJsonCacheOwner } from './cachedJson';

test('copies of one artist photograph share one upstream request and reuse it during the freshness window', async t => {
  setJsonCacheOwner('photo-test');
  t.after(() => setJsonCacheOwner(null));
  let calls=0;
  t.mock.method(globalThis,'fetch',async () => { calls++; return Response.json({photo:'https://example.test/artist.jpg'}); });
  assert.equal((await Promise.all(Array.from({length:100},()=>fetchDeezerArtistPhoto('Radiohead')))).every(x=>x==='https://example.test/artist.jpg'),true);
  assert.equal(await fetchDeezerArtistPhoto('Radiohead'),'https://example.test/artist.jpg');
  assert.equal(calls,1);
});
test('photo outages are not negative cached and 404s have short TTL', async t=>{
  setJsonCacheOwner('photo-fail');t.after(()=>setJsonCacheOwner(null));
  let calls=0, now=1000;t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'fetch',async()=>{calls++;return calls===1?new Response('',{status:503}):calls===2?new Response('',{status:404}):Response.json({photo:'https://example.test/new.jpg'});});
  assert.equal(await fetchDeezerArtistPhoto('test artist'),null);
  assert.equal(await fetchDeezerArtistPhoto('test artist'),null);
  assert.equal(await fetchDeezerArtistPhoto('test artist'),null);
  assert.equal(calls,2);
  now+=120001;
  assert.equal(await fetchDeezerArtistPhoto('test artist'),'https://example.test/new.jpg');
  assert.equal(calls,3);
});
test('preview keys preserve artist/title boundaries and the credited album', async t=>{
 setJsonCacheOwner('preview-key');t.after(()=>setJsonCacheOwner(null)); let calls=0;
 t.mock.method(globalThis,'fetch',async()=>Response.json({title:'track',preview:'https://example.test/'+(++calls)}));
 assert.notDeepEqual(await fetchTrackPreview('a|b','c','id'),await fetchTrackPreview('a','b|c','id'));
 assert.notDeepEqual(await fetchTrackPreview('a','b|c','id'),await fetchTrackPreview('a','b|c','other'));
 assert.equal(calls,3);
});
test('preview cache stays bounded over many lookups and old requests cannot cross account switch',async t=>{
  setJsonCacheOwner('before-switch');t.after(()=>setJsonCacheOwner(null));let calls=0;
  t.mock.method(globalThis,'fetch',async()=>Response.json({title:'track',preview:'https://example.test/'+(++calls)}));
  for(let i=0;i<200;i++) await fetchTrackPreview('artist','track-'+i);
  await fetchTrackPreview('artist','track-0');
  assert.equal(calls,201);
  let resolve!: (r:Response)=>void;
  const pending=new Promise<Response>(r=>resolve=r);
  t.mock.method(globalThis,'fetch',()=>pending);
  const old=fetchTrackPreview('artist','pending');
  await Promise.resolve();
  setJsonCacheOwner('after-switch');
  resolve(Response.json({title:'track',preview:'https://example.test/old'}));
  await assert.rejects(old);
});

test('account switch cancels a queued media lookup before issuing its request', async t => {
 setJsonCacheOwner('queued-old'); t.after(()=>setJsonCacheOwner(null)); let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({title:'track',preview:'https://example.test/queued'});});
 const stale=fetchTrackPreview('artist','queued');
 setJsonCacheOwner('queued-new');
 await assert.rejects(stale);
 assert.equal(calls,0);
});