import test from 'node:test';
import assert from 'node:assert/strict';
import { albumById, albumByReference } from './catalogIndex';

test('album lookup retains first matching id and never treats Spotify reference as a catalog slug', ()=>{
 const first={id:'a',spotifyId:'a-sp',title:'first'};
 const duplicate={id:'a',spotifyId:'b-sp',title:'second'};
 const items=[first,duplicate];
 assert.equal(albumById(items,'a'),first);
 assert.equal(albumById(items,'a-sp'),undefined);
 assert.equal(albumByReference(items,'a-sp'),first);
 assert.equal(albumByReference(items,'b-sp'),duplicate);
 assert.equal(albumById(items,'unknown'),undefined);
});
test('reference lookup preserves original array order even when a Spotify id collides with later catalog slug',()=>{
 const first={id:'a',spotifyId:'b'}, later={id:'b',spotifyId:'b-sp'};
 assert.equal(albumByReference([first,later],'b'),first);
});
test('a replaced catalog array is indexed independently',()=>{
 const x=[{id:'one',title:'old'}],y=[{id:'one',title:'new'}];
 assert.equal(albumById(x,'one')?.title,'old');
 assert.equal(albumById(y,'one')?.title,'new');
});
