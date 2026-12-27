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

// The owner explicitly chose these thirteen profiles, in this order.
test('editorial additions are appended with the verified catalog identities', () => {
  assert.equal(catalog.PINNED.length, 27);
  assert.deepEqual(catalog.PINNED.slice(14), [
    { name: 'Sir Soylok', id: '3rtbbQD20qZWKIac2W0GHH' },
    { name: 'cardinparis', id: '0MdhEdVT1sVKRI91df4yNo' },
    { name: 'Oxis', id: '3b3mTvNu2TQcbJSKrvsOYb' },
    { name: 'daine', id: '4lyCoxLN0aW7nJy5rec0tG' },
    { name: 'Bassvictim', id: '7f8ydynRRnrJBqWxevKLcM' },
    { name: 'Chrome Is Everything', id: '79AwwYDFXk6xJLx9Z39mug' },
    { name: 'people.', id: '5RtRJTDvMmzsPc0ooZRQDO' },
    { name: 'if i was a pony', id: '3t3zwTenPUimx09zxB0hRA' },
    { name: 'saesh', id: '1oTqW8kCCFPQ9fbMYZuMU6' },
    { name: 'Babe Dylan', id: '0xd16ai4mtpBCnoaAHCw1a' },
    { name: 'The Avalanches', id: '3C8RpaI3Go0yFF9whvKoED' },
    { name: 'Frost Children', id: '6R1kfr0GIWnwxY4zW11Vag' },
    { name: 'underscores', id: '7HfUJxeVTgrvhk0eWHFzV7' },
  ]);
});
