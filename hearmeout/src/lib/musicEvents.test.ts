import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeMusicEvent } from './musicEvents';

const base = {id:'event', name:'Artist — tour', dates:{start:{localDate:'2027-01-03'}}, classifications:[{segment:{name:'Music'}}], _embedded:{venues:[{name:'Venue', city:{name:'Paris'},country:{countryCode:'FR'}}], attractions:[{id:'a',name:'Artist'}]}};
test('real concerts keep event and artist separate', () => {
  const event=normalizeMusicEvent(base)!;
  assert.equal(event.kind,'concert'); assert.deepEqual(event.lineup,['Artist']); assert.equal(event.city,'Paris');
});
test('festival classification and common event names cannot become concerts', () => {
  const fest=normalizeMusicEvent({...base, name:'Coachella Valley Music and Arts Festival', dates:{start:{localDate:'2027-04-04'},end:{localDate:'2027-04-06'}}, _embedded:{...base._embedded, attractions:[{id:'f',name:'Coachella Valley Music and Arts Festival'},{id:'a',name:'Artist'}]}})!;
  assert.equal(fest.kind,'festival'); assert.equal(fest.endDate,'2027-04-06'); assert.deepEqual(fest.lineup,['Artist']);
  assert.equal(normalizeMusicEvent({...base,name:'Open Air',classifications:[{segment:{name:'Music'},genre:{name:'Music Festival'}}]})?.kind,'festival');
});
test('event classification is restricted, accessory tickets and invalid dates are rejected', () => {
  assert.equal(normalizeMusicEvent({...base,name:'Artist Parking Pass'}), null);
  assert.equal(normalizeMusicEvent({...base,classifications:[{segment:{name:'Sports'}}]}),null);
  assert.equal(normalizeMusicEvent({...base,dates:{start:{localDate:'2027-02-31'}}}),null);
  assert.equal(normalizeMusicEvent({...base,dates:{start:{localDate:'2027-01-03'},status:{code:'cancelled'}}}),null);
});
test('missing lineup stays empty; only trusted HTTPS links survive', () => {
  const event=normalizeMusicEvent({...base,name:'A festival',url:'javascript:alert(1)',_embedded:{venues:[]}})!;
  assert.deepEqual(event.lineup,[]); assert.equal(event.url,null);
});

test('classification-only festivals exclude their self-attraction and nonmusic listings from the artist list',()=>{
  const listing=normalizeMusicEvent({...base,name:'Open Air',classifications:[{segment:{name:'Music'},genre:{name:'Music Festival'}}],_embedded:{attractions:[{id:'fest',name:'Open Air'},{id:'food',name:'Food',classifications:[{segment:{name:'Miscellaneous'}}]},{id:'a',name:'Artist'}]}})!;
  assert.equal(listing.kind,'festival');assert.deepEqual(listing.lineup,['Artist']);
});
import { eventInTimeWindow, eventTimeWindow } from './musicEvents';
test('recent dates end yesterday; today and future dates belong to upcoming, not recent',()=>{
  const now=new Date('2026-12-23T16:30:00Z');
  const event=(day:string)=>({date:day,kind:'concert' as const,endDate:null});
  assert.equal(eventInTimeWindow(event('2026-12-23'),true,now),false);
  assert.equal(eventInTimeWindow(event('2026-12-23'),false,now),true);
  assert.equal(eventInTimeWindow(event('2026-12-22'),true,now),true);
  assert.equal(eventInTimeWindow(event('2026-12-22'),false,now),false);
  assert.equal(eventInTimeWindow(event('2026-09-10'),true,now),false);
  assert.equal(eventInTimeWindow(event('2027-01-01'),false,now),true);
  assert.ok(eventTimeWindow(false,now).startDateTime<='2026-12-23T00:00:00Z');
});