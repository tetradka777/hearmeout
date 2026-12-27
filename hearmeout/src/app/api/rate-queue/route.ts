import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchAllRows, fetchCompleteRows } from '@/lib/supabasePaginate';
import { byMostPlayed } from '@/lib/designMetrics';
import { ALBUMS } from '@/lib/data';

export type QueueAlbum = { albumId: string; plays: number; minutes: number };
const MAX = 60;
const TTL_MS = 5 * 60 * 1000;
const memo = new Map<string, { at: number; items: QueueAlbum[] }>();
const pending = new Map<string, Promise<QueueAlbum[]>>();
const SPOTIFY_OF = new Map(ALBUMS.filter(a => a.spotifyId).map(a => [a.id, a.spotifyId as string]));
const privateHeaders = { 'Cache-Control': 'private, no-store' };

async function compute(userId: string): Promise<QueueAlbum[]> {
  const admin = supabaseAdmin();
  const [history, rated] = await Promise.all([
    fetchAllRows<{ album_id: string | null; duration_ms: number | null }>((f,t) => admin.from('listening_events').select('album_id, duration_ms').eq('user_id', userId).not('album_id', 'is', null).order('id', {ascending:false}).range(f,t), 60000, 6),
    fetchCompleteRows<{album_id:string}>((f,t) => admin.from('ratings').select('album_id').eq('user_id', userId).order('album_id').range(f,t), 3),
  ]);
  if (history.error || rated.error) throw new Error('queue_read_failed');
  const done = new Set<string>();
  for (const r of rated.rows) {
    done.add(r.album_id);
    const alias = SPOTIFY_OF.get(r.album_id);
    if(alias) done.add(alias);
  }
  const byAlbum = new Map<string, {plays:number;ms:number}>();
  for (const r of history.rows) {
    if(!r.album_id || done.has(r.album_id)) continue;
    const cur = byAlbum.get(r.album_id) || {plays:0,ms:0};
    cur.plays++; cur.ms += r.duration_ms || 0;
    byAlbum.set(r.album_id,cur);
  }
  return [...byAlbum.entries()].filter(([,v])=>v.plays>=3).sort((a,b)=>byMostPlayed(a[1], b[1]) || a[0].localeCompare(b[0])).slice(0,MAX)
    .map(([albumId,v])=>({albumId,plays:v.plays,minutes:Math.round(v.ms/60000)}));
}

export async function GET(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({error:'not_registered'}, {status:401,headers:privateHeaders});
  const fresh = new URL(request.url).searchParams.has('fresh');
  const hit = memo.get(userId);
  if (hit && !fresh && Date.now()-hit.at<TTL_MS) return NextResponse.json(hit.items,{headers:privateHeaders});
  // Concurrent clients for the same account share one expensive scan. A fresh
  // request after an import cannot be overwritten by an older in-flight scan.
  let job = fresh ? undefined : pending.get(userId);
  if (!job) {
    const next = compute(userId).then(items => {
      if(pending.get(userId) === next) {
        memo.set(userId,{at:Date.now(),items});
        if(memo.size>2000) memo.delete(memo.keys().next().value as string);
      }
      return items;
    }).finally(()=>{if(pending.get(userId)===next) pending.delete(userId);});
    pending.set(userId,next);job=next;
  }
  try { return NextResponse.json(await job,{headers:privateHeaders}); }
  catch { return NextResponse.json({error:'queue_read_failed'},{status:503,headers:privateHeaders}); }
}
