import { NextResponse } from 'next/server';
import { closedBetaEnabled } from '@/lib/betaPolicy';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { maybeRunAutoSync } from '@/lib/autoSync';
import { maybeSendWeeklyRecaps } from '@/lib/weeklyRecapPush';
import { maybeNotifyReleases } from '@/lib/releaseNotify';
import { maybeUpdateRising } from '@/lib/risingArtists';
import { maybeSendReleaseReminders } from '@/lib/releaseCalendar';
import { maybeSendStreakReminders } from '@/lib/streakPush';

// Keep-alive target (cron-job.org / UptimeRobot / the GitHub Actions ping):
// any incoming request keeps Render's free instance awake. Once an hour it
// also does one small database job, which keeps the Supabase free project
// from being paused after a week without activity: it deletes cache rows
// that expired more than three days ago (past the cache's stale window, so
// nothing reads them any more). It also starts the background Spotify
// sync (lib/autoSync). Neither is awaited for long, and a database problem
// never fails the ping.
export const dynamic = 'force-dynamic';

const EVERY_MS = 3600000;
let lastRun = 0;

export async function GET() {
  if(closedBetaEnabled){
    try{const db=supabaseAdmin();const checks=await Promise.all([db.from('hmo_limits').select('bucket',{head:true}).limit(1),db.from('hmo_beta_members').select('user_id',{head:true}).limit(1)]);if(checks.some(x=>x.error))return NextResponse.json({error:'database_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
    catch{return NextResponse.json({error:'database_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  // Background Spotify sync rides on the same ping (lib/autoSync, at most
  // every 20 minutes, not awaited).
  maybeRunAutoSync();
  // Monday's "weekly recap is ready" push (lib/weeklyRecapPush).
  maybeSendWeeklyRecaps();
  // New releases by people's artists, every 3 hours (lib/releaseNotify).
  maybeNotifyReleases();
  // Lesser-known artists: today's Deezer fan counts (lib/risingArtists).
  maybeUpdateRising();
  // "Remind me on release day" (lib/releaseCalendar), hourly.
  maybeSendReleaseReminders();
  // "Keep your rating streak" at 19:00 local (lib/streakPush).
  maybeSendStreakReminders();
  if (Date.now() - lastRun > EVERY_MS) {
    lastRun = Date.now();
    try {
      // Old entries stay for 60 days past their time: while Spotify is down or
      // blocking the app, a stale answer is what keeps pages working. Signed
      // preview links are useless after 15 minutes, so those go after a day.
      await supabaseAdmin().from('spotify_cache').delete().lt('expires_at', new Date(Date.now() - 60 * 86400000).toISOString());
      await supabaseAdmin().from('spotify_cache').delete().like('key', 'dz-preview:%').lt('expires_at', new Date(Date.now() - 86400000).toISOString());
      // Expired sessions and rate buckets no longer serve any purpose.
      const now = new Date().toISOString();
      await supabaseAdmin().from('hmo_sessions').delete().lt('expires_at',now);
      await supabaseAdmin().from('hmo_limits').delete().lt('expires',now);
      // Error log: 30 days is plenty (migration 027).
      await supabaseAdmin().from('app_errors').delete().lt('created_at', new Date(Date.now() - 30 * 86400000).toISOString());
    } catch {
      // The ping's job is keeping the server up; the cleanup can wait.
    }
  }
  return NextResponse.json({ ok: true, mode:closedBetaEnabled?'closed-beta':'public', at: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
}
