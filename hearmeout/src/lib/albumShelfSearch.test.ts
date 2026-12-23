import assert from 'node:assert/strict';
import test from 'node:test';
import { shelfEditionKey, rankShelfAlbums } from './albumShelfSearch';
import type { Album } from './types';
const base = { title:'Thriller', artist:'Michael Jackson', year:1982, genre:'Pop', genreBucket:'Pop', tracklist:[] };
test('physical shelf search collapses identical album labels and provider aliases without hiding distinct editions',()=>{
  const records: Album[] = [
    { ...base, id:'thriller', spotifyId:'1x6guHfwvOGsIQgRK5v1' },
    { ...base, id:'michael-jackson-thriller', spotifyId:'2ANVost0y2y52ema1E9xAZ' },
    { ...base, id:'1x6guHfwvOGsIQgRK5v1' },
    { ...base, id:'thriller-deluxe', title:'Thriller (Deluxe Edition)' },
    { ...base, id:'thriller-2022', year:2022 },
  ];
  assert.deepEqual(rankShelfAlbums(records,'Thirller').map(r=>r.id), ['thriller','thriller-deluxe','thriller-2022']);
  assert.notEqual(shelfEditionKey(records[0]),shelfEditionKey(records[3]));
  assert.notEqual(shelfEditionKey(records[0]),shelfEditionKey(records[4]));
});
