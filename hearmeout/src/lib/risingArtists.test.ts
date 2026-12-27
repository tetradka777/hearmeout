import test from 'node:test';
import assert from 'node:assert/strict';
import * as catalog from './risingArtists';

test('lesser-known artists are exclusively the manually selected entries in their editorial order', async () => {
  // Guard first: the old implementation starts a background provider/DB scan.
  assert.equal('maybeUpdateRising' in catalog,false,'automatic related-artist job must not exist');
  const response=await catalog.risingArtists();
  assert.deepEqual(response.pinned,catalog.PINNED.map(({name,id})=>({name,id,photo:null})));
  assert.deepEqual(response.rising,[],'old clients must not receive automatically ranked artists');
  assert.equal(new Set(response.pinned.map(a=>a.id)).size,response.pinned.length);
  for(const a of response.pinned){assert.ok(a.name.trim());assert.match(a.id,/^[A-Za-z0-9]{22}$/);}
});
