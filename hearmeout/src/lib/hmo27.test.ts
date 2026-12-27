import test from 'node:test';
import assert from 'node:assert/strict';
import * as queue from './rateQueueState';
import * as recap from './recapTone';

test('queue chooses a requested album and moves to its successor after removal', () => {
  const ids = ['a','b','c','d'];
  assert.equal((queue as unknown as {queueFocus:(ids:string[], selected:string|null, previous:string[])=>string|null}).queueFocus(ids,'c',ids),'c');
  assert.equal((queue as unknown as {queueFocus:(ids:string[], selected:string|null, previous:string[])=>string|null}).queueFocus(['a','b','d'],'c',ids),'d');
  assert.equal((queue as unknown as {queueFocus:(ids:string[], selected:string|null, previous:string[])=>string|null}).queueFocus(['a','b'],'d',ids),'b');
  assert.equal((queue as unknown as {queueFocus:(ids:string[], selected:string|null, previous:string[])=>string|null}).queueFocus([],null,ids),null);
});
test('recap artwork always belongs to the most played track, never an unrelated top album', () => {
  const pick=(recap as unknown as {recapArtwork:(r:unknown)=>string|undefined}).recapArtwork;
  assert.equal(pick({topSongs:[{albumId:'song-album',cover:'/song.jpg'}],topAlbum:{albumId:'other',cover:'/wrong.jpg'}}),'/song.jpg');
  assert.equal(pick({topSongs:[{albumId:'song-album'}],topAlbums:[{albumId:'song-album',cover:'/right.jpg'}],topAlbum:{albumId:'other',cover:'/wrong.jpg'}}),'/right.jpg');
  assert.equal(pick({topSongs:[{albumId:'song-album'}],topAlbum:{albumId:'other',cover:'/wrong.jpg'}}),undefined);
  assert.equal(pick(undefined),undefined);
});
