import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchAllRows } from '@/lib/supabasePaginate';
import { concertsConfigured, cachedArtistConcerts, popularConcerts, regionFirst, searchConcertEvents, fetchMusicEvent, type Concert } from '@/lib/concerts';
import { rankListeningArtists } from '@/lib/artistIdentity';
import { upstreamErrorResponse } from '@/lib/upstreamError';

export type ConcertFeedItem = Concert & { artist: string; artistId: string | null; group: 'yours' | 'popular'; photo?: string | null };
const json = (body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request:NextRequest) {
  const userId=await getCurrentUserId();
  if(!userId) return json({error:'not_registered'},401);
  const params=request.nextUrl.searchParams;
  const rawCountry=(params.get('country')||'').toUpperCase();
  const country=/^[A-Z]{2}$/.test(rawCountry)?rawCountry:null;
  if(params.has('q')){
    const q=(params.get('q')||'').trim();
    if(q.length<2||q.length>120)return json({error:'invalid_query'},400);
    if(!concertsConfigured())return json({configured:false,items:[]});
    try{return json({configured:true,items:await searchConcertEvents(q,country)});}
    catch(e){return upstreamErrorResponse(e,'/api/concerts');}
  }
  if(params.has('eventId')){
    const id=params.get('eventId')||'';
    if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))return json({error:'invalid_event'},400);
    if(!concertsConfigured())return json({configured:false,event:null});
    try{return json({configured:true,event:await fetchMusicEvent(id)});}
    catch(e){return upstreamErrorResponse(e,'/api/concerts');}
  }
  if(!concertsConfigured())return json({configured:false,items:[]});
  const recent=params.get('recent')==='1';
  const limit=recent?5:8, popularLimit=recent?15:35, perArtist=recent?8:30;
  const since=new Date(Date.now()-182*86400000).toISOString();
  const admin=supabaseAdmin();
  const [{rows:plays},{data:follows},{data:loved}]=await Promise.all([
    fetchAllRows((f,t)=>admin.from('listening_events').select('artist,artist_id,duration_ms').eq('user_id',userId).gte('played_at',since).order('id').range(f,t)),
    admin.from('artist_follows').select('artist_id,artist_name').eq('user_id',userId).order('created_at',{ascending:false}).limit(limit),
    admin.from('loved_items').select('item_type,item_id,title,artist').eq('user_id',userId).order('created_at',{ascending:false}).limit(limit*3),
  ]);
  const ranked=rankListeningArtists(plays);
  const selected=new Map<string,{name:string;id:string|null}>();
  const add=(name:unknown,id:unknown)=>{
    if(typeof name!=='string'||!name.trim()||selected.has(name.trim().toLowerCase()))return;
    selected.set(name.trim().toLowerCase(),{name:name.trim(),id:typeof id==='string'?id:null});
  };
  // Explicit likes and follows first, with space reserved for listening.
  for(const a of ranked.slice(0,Math.ceil(limit/2)))add(a.name,a.id);
  for(const row of loved||[])add(row.item_type==='artist'?row.title:row.artist,row.item_type==='artist'?row.item_id:null);
  for(const row of follows||[])add(row.artist_name,row.artist_id);
  for(const a of ranked)add(a.name,a.id);
  const rows:ConcertFeedItem[]=[];
  let providerSucceeded=false;
  const used=new Set<string>();
  const push=(c:Concert,artist:string,artistId:string|null,group:'yours'|'popular',photo?:string|null)=>{
    if(used.has(c.id))return;used.add(c.id);rows.push({...c,artist,artistId,group,photo});
  };
  // Parallel public and personal lookups, paced globally in concerts.ts.
  const yours=Array.from(selected.values()).slice(0,limit);
  const personal=Promise.allSettled(yours.map(async({name,id})=>({name,id,concerts:await cachedArtistConcerts(name,id,recent)})));
  const popular=Promise.allSettled([popularConcerts(country,recent),...(country?[popularConcerts(null,recent)]:[])]);
  const [personalRows,popularRows]=await Promise.all([personal,popular]);
  for(const result of personalRows)if(result.status==='fulfilled'){
    providerSucceeded=true;const {name,id,concerts}=result.value;
    for(const c of regionFirst(concerts,country).slice(0,perArtist))push(c,name,id,'yours');
  }
  let n=0;const grouped=new Set<string>();
  for(const result of popularRows)if(result.status==='fulfilled'){
    providerSucceeded=true;
    for(const {artist,photo,concerts} of result.value){
      const key=artist.toLowerCase();
      if(grouped.has(key)||n>=popularLimit)continue;
      grouped.add(key);n++;
      for(const c of regionFirst(concerts,country).slice(0,perArtist))push(c,artist,null,'popular',photo);
    }
  }
  if(!providerSucceeded)return json({error:'upstream_error'},502);
  return json({configured:true,items:recent?rows.sort((a,b)=>b.date.localeCompare(a.date)):rows});
}
