import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLibrary } from './musicbrainz';

test('single category query uses one bounded fallback and real names for misspellings', async () => {
  const calls: string[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      const q = url.searchParams.get('query')!;
      calls.push(q);
      assert.match(url.pathname, /\/artist\//);
      return Response.json({ artists: q.includes('~1') ? [{id:'real-artist',name:'Radiohead'},{id:'unrelated',name:'Other Music'}] : [] });
    };
    const result = await searchLibrary('radiohed', undefined, {artists:true, records:false});
    assert.deepEqual(result.artists.map(x=>x.id), ['real-artist']);
    assert.deepEqual(result.groups, []);
    assert.deepEqual(result.suggestions, ['Radiohead']);
    assert.deepEqual(calls, ['radiohed','radiohed~1']);
  } finally { globalThis.fetch = original; }
});

test('exact catalog match wins without a redundant fallback lookup', async () => {
  const calls: string[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      calls.push(url.searchParams.get('query')!);
      return Response.json({ artists: [{id:'prefix',name:'Pink Floyd Tribute'},{id:'exact',name:'Pink Floyd'}] });
    };
    const result = await searchLibrary('pink floyd', undefined, {artists:true, records:false});
    assert.deepEqual(result.artists.map(x=>x.id), ['exact','prefix']);
    assert.deepEqual(calls, ['pink floyd']);
    assert.deepEqual(result.suggestions, []);
  } finally { globalThis.fetch = original; }
});
test('unrelated remote hits trigger one fallback, but no invented candidate', async () => {
  const calls: string[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      const q = url.searchParams.get('query')!;
      calls.push(q);
      return Response.json({artists:q.includes('~1') ? [{id:'close',name:'Portishead'}] : [{id:'wrong',name:'Headphones',score:40}]});
    };
    const result = await searchLibrary('portished',undefined,{artists:true,records:false});
    assert.deepEqual(result.artists.map(x=>x.id),['close']);
    assert.deepEqual(result.suggestions,['Portishead']);
    assert.deepEqual(calls,['portished','portished~1']);
  } finally { globalThis.fetch = original; }
});
