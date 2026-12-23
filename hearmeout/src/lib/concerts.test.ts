import test from 'node:test';
import assert from 'node:assert/strict';
import { searchConcertEvents, fetchMusicEvent, fetchArtistConcerts } from './concerts';

const classification=[{segment:{name:'Music'}}];
const venue={name:'Concert venue',city:{name:'Paris'},country:{countryCode:'FR'}};
const artist={id:'artist-id',name:'Fixture Artist'};
const day=(offset:number)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
const show={id:'concert-fixture',name:'Fixture Artist – Show',classifications:classification,dates:{start:{localDate:day(3)}},_embedded:{venues:[venue],attractions:[artist]}};
const recentShow={...show,id:'recent-fixture',dates:{start:{localDate:day(-3)}}};
const festival={...show,id:'festival-fixture',name:'Coachella Valley Music and Arts Festival',dates:{start:{localDate:day(40)},end:{localDate:day(42)}},_embedded:{venues:[venue],attractions:[{id:'festival-id',name:'Coachella Valley Music and Arts Festival'},artist]}};
test('provider search only returns concert events and does not synthesize details',async(t)=>{
  const calls:URL[]=[];
  t.mock.method(globalThis,'fetch',async(input:URL|string|Request)=>{
    const u=new URL(String(input));calls.push(u);
    assert.equal(u.host,'app.ticketmaster.com');
    if(u.pathname.endsWith('/attractions.json'))return Response.json({_embedded:{attractions:[artist]}});
    if(u.pathname.endsWith('/events/festival-fixture.json'))return Response.json(festival);
    return Response.json({_embedded:{events:[show,recentShow,festival,{...show,id:'accessory',name:'Parking Pass'}]}});
  });
  const result=await searchConcertEvents('fixture-query','FR');
  assert.deepEqual(result.map(e=>e.id),['concert-fixture','recent-fixture']);
  assert.ok(calls.every(u=>u.searchParams.get('classificationName')==='music'));
  assert.ok(calls.some(u=>u.searchParams.has('endDateTime')));
  const before=calls.length;
  await searchConcertEvents('fixture-query','FR');
  assert.equal(calls.length,before);
  const event=await fetchMusicEvent('festival-fixture');
  assert.equal(event?.kind,'festival');assert.equal(event?.endDate,day(42));assert.deepEqual(event?.lineup,['Fixture Artist']);
  assert.equal(await fetchMusicEvent('../garbage'),null);
  const artistEvents=await fetchArtistConcerts('Fixture Artist',null,true);
  assert.deepEqual(artistEvents.map(e=>e.id),['recent-fixture']);
  const futureEvents=await fetchArtistConcerts('Fixture Artist',null,false);
  assert.deepEqual(futureEvents.map(e=>e.kind),['concert','festival']);
});
