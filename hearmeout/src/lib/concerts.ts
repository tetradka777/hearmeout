import { createHash } from 'node:crypto';
import { MusicEventCache } from './musicEventCache';
import { RateLimitError } from './upstreamError';
import { normalizeMusicEvent, eventTimeWindow, eventInTimeWindow, type MusicEvent, type TmEvent, type TmAttraction } from './musicEvents';

// Ticketmaster Discovery: authenticated server requests, never expose API key.
export type Concert = MusicEvent;
const cachedEvents=new MusicEventCache();
const BASE = 'https://app.ticketmaster.com/discovery/v2';
export function concertsConfigured() { return !!process.env.TICKETMASTER_API_KEY; }
let blockedUntil = 0;
let nextRequestAt = 0;
async function tm(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  if (Date.now() < blockedUntil) throw new RateLimitError(Math.ceil((blockedUntil - Date.now()) / 1000));
  const now=Date.now();
  const slot=Math.max(now,nextRequestAt);
  if (slot-now>5000) throw new RateLimitError(2);
  nextRequestAt=slot+220;
  if(slot>now) await new Promise(resolve=>setTimeout(resolve,slot-now));
  if (Date.now() < blockedUntil) throw new RateLimitError(Math.ceil((blockedUntil - Date.now()) / 1000));
  const url = new URL(BASE+path);
  url.searchParams.set('apikey', process.env.TICKETMASTER_API_KEY || '');
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  const res = await fetch(url,{signal:AbortSignal.timeout(7000)});
  if(res.status===429) {
    const reset=Date.parse(res.headers.get('rate-limit-reset')||'');
    blockedUntil=Number.isFinite(reset) && reset>Date.now()?reset:Date.now()+60000;
    throw new RateLimitError(Math.ceil((blockedUntil-Date.now())/1000));
  }
  if(!res.ok) throw new Error('Ticketmaster request failed: '+res.status);
  return res.json();
}
const spotifyIdOf=(a:TmAttraction)=>a.externalLinks?.spotify?.[0]?.url?.match(/artist\/([A-Za-z0-9]{22})/)?.[1]??null;
function attractionId(artistName:string,spotifyArtistId?:string|null):Promise<string|null>{
  return cachedEvents.read('tm-attraction:v3:'+artistName.toLowerCase()+':'+(spotifyArtistId??''),24*3600000,async()=>{
    const result=await tm('/attractions.json',{keyword:artistName,classificationName:'music',size:'10'});
    const same=((result._embedded as {attractions?:TmAttraction[]}|undefined)?.attractions||[]).filter(a=>a.name.toLowerCase()===artistName.toLowerCase());
    if(!spotifyArtistId)return same[0]?.id??null;
    return (same.find(a=>spotifyIdOf(a)===spotifyArtistId)||same.find(a=>!spotifyIdOf(a)))?.id??null;
  });
}
function isArtistsEvent(e:TmEvent,id:string,artistName:string,event:MusicEvent):boolean {
  const acts=e._embedded?.attractions;
  if(!acts?.length)return event.kind==='concert';
  if(event.kind==='festival')return acts.some(a=>a.id===id);
  if(acts[0].id!==id)return false;
  return !acts.some(a=>a.id!==id && a.name.toLowerCase().startsWith(artistName.toLowerCase()+' '));
}
function items(result:Record<string,unknown>):TmEvent[]{
  return ((result._embedded as {events?:TmEvent[]}|undefined)?.events)||[];
}
export async function fetchArtistConcerts(artistName:string,spotifyArtistId?:string|null,recent=false):Promise<Concert[]>{
  const id=await attractionId(artistName,spotifyArtistId);
  if(!id)return [];
  const events=await tm('/events.json',{attractionId:id,classificationName:'music',sort:recent?'date,desc':'date,asc',size:'50',...eventTimeWindow(recent)});
  return items(events).flatMap(e=>{
    const normalized=normalizeMusicEvent(e);
    return normalized && eventInTimeWindow(normalized,recent) && isArtistsEvent(e,id,artistName,normalized) ? [normalized] : [];
  });
}
export function regionFirst(list:Concert[],countryCode:string|null):Concert[]{
  const cc=countryCode && /^[A-Z]{2}$/.test(countryCode)?countryCode:null;
  return cc?[...list.filter(c=>c.country===cc),...list.filter(c=>c.country!==cc)]:list;
}
export function cachedArtistConcerts(artistName:string,spotifyArtistId?:string|null,recent=false):Promise<Concert[]>{
  return cachedEvents.read('concerts:v6:'+(recent?'recent:':'upcoming:')+artistName.toLowerCase()+':'+(spotifyArtistId??''),6*3600000,()=>fetchArtistConcerts(artistName,spotifyArtistId,recent)).then(rows=>rows.filter(e=>eventInTimeWindow(e,recent)));
}
export type PopularConcerts={artist:string;photo:string|null;concerts:Concert[]}[];
export function popularConcerts(countryCode:string|null,recent=false):Promise<PopularConcerts>{
  const cc=countryCode && /^[A-Z]{2}$/.test(countryCode)?countryCode:null;
  return cachedEvents.read('tm-popular:v3:'+(recent?'recent:':'upcoming:')+(cc??'world'),6*3600000,async()=>{
    const byArtist=new Map<string,PopularConcerts[number]>();
    const params:Record<string,string>={classificationName:'music',sort:'relevance,desc',size:'100',...eventTimeWindow(recent)};
    if(cc)params.countryCode=cc;
    for(const e of items(await tm('/events.json',params))){
      const event=normalizeMusicEvent(e);
      if(!event||!eventInTimeWindow(event,recent))continue;
      const head=e._embedded?.attractions?.[0];
      const artist=event.kind==='festival'?event.name:head?.name||event.name;
      const key=artist.toLowerCase();
      const img=head?.images?.filter(i=>['1_1','4_3'].includes(i.ratio||'')&&(i.width??0)>=300).sort((a,b)=>(a.width??0)-(b.width??0))[0];
      const cur=byArtist.get(key)||{artist,photo:event.kind==='festival'?event.image:img?.url??event.image,concerts:[]};
      if(!cur.concerts.some(c=>c.id===event.id))cur.concerts.push(event);
      byArtist.set(key,cur);
    }
    for(const a of byArtist.values())a.concerts.sort((x,y)=>recent?y.date.localeCompare(x.date):x.date.localeCompare(y.date));
    return [...byArtist.values()];
  }).then(rows=>rows.map(row=>({...row,concerts:row.concerts.filter(e=>eventInTimeWindow(e,recent))})).filter(row=>row.concerts.length));
}
// Searches only Ticketmaster music events; no generic catalog search.
// Upcoming and recently played dates, globally; viewer region simply prioritizes.
export async function searchConcertEvents(query:string,country:string|null):Promise<MusicEvent[]>{
  const key=query.trim().toLowerCase();
  const data=await cachedEvents.read('tm-event-search:v2:'+createHash('sha256').update(key).digest('hex'),300000,async()=>{
    const params={keyword:key,classificationName:'music',size:'70',sort:'relevance,desc'};
    const upcoming=items(await tm('/events.json',{...params,...eventTimeWindow(false)}));
    let recent:TmEvent[]=[];
    try{recent=items(await tm('/events.json',{...params,...eventTimeWindow(true)}));}catch{/* Upcoming results remain usable. */}
    return [...new Map([...upcoming,...recent].flatMap(e=>{ const data=normalizeMusicEvent(e);return data?.kind==='concert'?[[data.id,data] as const]:[]; })).values()];
  });
  return regionFirst(data,country).slice(0,70);
}
export function fetchMusicEvent(id:string):Promise<MusicEvent|null> {
  if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))return Promise.resolve(null);
  return cachedEvents.read('tm-event:v2:'+id,6*3600000,async()=>normalizeMusicEvent(await tm('/events/'+encodeURIComponent(id)+'.json',{}) as TmEvent));
}
