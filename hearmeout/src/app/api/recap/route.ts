import { yearHighlights } from '@/lib/yearHighlights';
import { labelArtists } from '@/lib/artistLabels';
import { rankRecapAlbums } from '@/lib/designMetrics';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import { fetchCompleteRows, visitCompletePages } from '@/lib/supabasePaginate';
import { canViewProfileData } from '@/lib/userProfile';
import { DEFAULT_PRIVACY, fetchPrivacy } from '@/lib/privacy';
import { ratingVisibleTo } from '@/lib/privacyBoundary';
import type { RecapData, RecapPeriod } from '@/lib/types';
import { parseSeasonKey, seasonBounds } from '@/lib/seasons';
import { completedWeekRange } from '@/lib/weeks';
import { computeMonthAwards, type AwardEvent } from '@/lib/monthAwards';
import type { ApiUser } from '@/lib/types';

// Finished recaps per viewer + query for a few minutes, like /api/stats.
const MEMO_TTL_MS = 3 * 60 * 1000;
const RECAP_MEMO = new Map<string, { at: number; body: RecapData }>();

type Row = { track_id: string | null; track_title: string | null; artist: string | null; artist_id: string | null; album_id: string | null; cover_url: string | null; genre: string | null; duration_ms: number | null; played_at: string; release_year: number | null; album: string | null };

export async function GET(request: NextRequest) {
  const viewerId = await getCurrentUserId();
  if (!viewerId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });

  const url = new URL(request.url);
  const period = (url.searchParams.get('period') as RecapPeriod) || 'day';
  const targetUserId = url.searchParams.get('userId') || viewerId;
  // vRecap() in the prototype has a second chip row for day (Today/
  // Yesterday) and month (This month/Last month) — real calendar-boundary
  // windows, not a rolling "last N days".
  const offset = Number(url.searchParams.get('offset') || 0) || 0;

  const admin = supabaseAdmin();

  // Same friends-only boundary as the profile page itself — a recap is just
  // another view into someone's listening data.
  if (!(await canViewProfileData(admin, targetUserId, viewerId))) {
    return NextResponse.json({ error: 'not_friends' }, { status: 403 });
  }
  const memoKey = `${viewerId}|${[...url.searchParams.entries()].sort().join('&')}`;
  const memo = targetUserId === viewerId ? RECAP_MEMO.get(memoKey) : undefined;
  if (memo && Date.now() - memo.at < MEMO_TTL_MS) return NextResponse.json(memo.body);

  // An explicit ?season=2025-summer picks a real historical window instead
  // of "the last 90 days from now" — parsed to real calendar-month bounds.
  const seasonParam = url.searchParams.get('season');
  const parsedSeason = seasonParam ? parseSeasonKey(seasonParam) : null;
  // Day, week and month follow the viewer's own clock (?tz = the browser's
  // getTimezoneOffset()): a new week's recap appears at Monday 00:00 where
  // they are, not at midnight UTC (03:00 in Moscow, Sunday evening in the
  // Americas). The windows are worked out on local dates, then moved to
  // real instants for the queries; the answer's range keeps the local
  // dates, which is what the labels show.
  const tzMin = Math.max(-840, Math.min(840, Number(url.searchParams.get('tz')) || 0));
  const shiftMs = -tzMin * 60000;
  const now = new Date(Date.now() + shiftMs);
  const toInstant = (iso: string) => new Date(new Date(iso).getTime() - shiftMs).toISOString();
  let since: string;
  let until: string | null = null;
  if (parsedSeason) {
    const { start, end } = seasonBounds(parsedSeason.year, parsedSeason.season);
    since = start.toISOString();
    until = end.toISOString();
  } else if (period === 'week') {
    // Spec 6.12: the last completed week (offset 0) and the weeks before it.
    const { start, end } = completedWeekRange(Math.min(0, offset), url.searchParams.get('weekStart') === 'sun' ? 'sun' : 'mon', now);
    since = start.toISOString();
    until = end.toISOString();
  } else if (period === 'year') {
    // The year in review: this calendar year (offset 0) or an earlier one.
    const y = now.getUTCFullYear() + Math.min(0, offset);
    since = new Date(Date.UTC(y, 0, 1)).toISOString();
    until = new Date(Date.UTC(y + 1, 0, 1)).toISOString();
  } else if (period === 'month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    since = start.toISOString();
    until = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)).toISOString();
  } else {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
    since = start.toISOString();
    until = new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString();
  }
  const labelRange = { start: since, end: until };
  if (!parsedSeason) {
    since = toInstant(since);
    until = until ? toInstant(until) : null;
  }

  // Paginated for the same reason as /api/stats: PostgREST caps a single
  // request at its project max-rows (1000 by default) no matter what
  // .limit() is requested. That's what made "month" and "season" recaps
  // look identical — both got silently truncated to the same first 1000
  // rows once a range held more than that, regardless of period length —
  // and ordering by recency (added alongside this) makes them genuinely
  // diverge instead of coincidentally overlapping.
  const { rows, error } = await fetchCompleteRows<Row>((from, to) => {
    let q = admin
      .from('listening_events')
      .select('track_id, track_title, artist, artist_id, album_id, album, cover_url, genre, duration_ms, release_year, played_at')
      .eq('user_id', targetUserId)
      .gte('played_at', since);
    if (until) q = q.lt('played_at', until);
    return q.order('played_at', { ascending: false }).order('id', { ascending: false }).range(from, to);
  // A whole year of plays is a lot more rows than a week.
  }, period === 'year' ? 8 : 6);
  if (error) return NextResponse.json({ error }, { status: 500 });
  const listeningMs = rows.reduce((s, r) => s + (r.duration_ms || 0), 0);
  const minutes = Math.round(listeningMs / 60000);
  const uniqueArtists = new Set(rows.map((r) => r.artist_id || r.artist).filter(Boolean)).size;

  type ArtistAgg = { id: string | null; name: string; cover: string | null; count: number };
  type TrackAgg = { title: string; artist: string; albumId: string | null; cover: string | null; count: number };

  const artistAgg = new Map<string, ArtistAgg>();
  const trackAgg = new Map<string, TrackAgg>();
  const genreCounts = new Map<string, number>();

  for (const r of rows) {
    if (r.artist) {
      const key = r.artist_id || r.artist;
      const existing = artistAgg.get(key);
      if (existing) existing.count += 1;
      else artistAgg.set(key, { id: r.artist_id, name: r.artist, cover: r.cover_url, count: 1 });
    }
    if (r.track_title && r.artist) {
      const key = r.track_id || `${r.track_title}—${r.artist}`;
      const existing = trackAgg.get(key);
      if (existing) existing.count += 1;
      else trackAgg.set(key, { title: r.track_title, artist: r.artist, albumId: r.album_id, cover: r.cover_url, count: 1 });
    }
    if (r.genre) genreCounts.set(r.genre, (genreCounts.get(r.genre) || 0) + 1);
  }

  const topArtists = [...artistAgg.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((a) => ({ id: a.id, name: a.name, cover: a.cover, plays: a.count }));
  await labelArtists(topArtists, rows);
  const topSongs = [...trackAgg.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((t) => ({ title: t.title, artist: t.artist, albumId: t.albumId, cover: t.cover, plays: t.count }));
  // Day by day (rev 10 recap, week only): minutes on each of the seven
  // local days, counted from the window's start.
  const daily: number[] | undefined = period === 'week' && !parsedSeason ? new Array(7).fill(0) : undefined;
  if (daily) {
    const start = new Date(since).getTime();
    for (const r of rows) {
      const i = Math.floor((new Date(r.played_at).getTime() - start) / 86400000);
      if (i >= 0 && i < 7) daily[i] += (r.duration_ms || 0) / 60000;
    }
    for (let i = 0; i < 7; i++) daily[i] = Math.round(daily[i]);
  }
  const totalGenre = [...genreCounts.values()].reduce((s, n) => s + n, 0);
  const topGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, period === "year" ? 5 : 3)
    .map(([genre, n]) => ({ genre, pct: totalGenre ? Math.round((n / totalGenre) * 100) : 0 }));

  // Story-card numbers (spec 3.12 / 6.12): new artists, average score and
  // awards for the same window.
  const artistIds = [...new Set(rows.map((r) => r.artist_id).filter((x): x is string => !!x))];
  const heardBefore = new Set<string>();
  const [priorError, periodRatings, awards] = await Promise.all([
    artistIds.length
      ? visitCompletePages<{ artist_id: string | null }>((from, to) => {
          let prior = admin.from('listening_events').select('artist_id').eq('user_id', targetUserId).lt('played_at', since);
          // A truncated IN list makes every artist after #300 appear new.
          if (artistIds.length <= 200) prior = prior.in('artist_id', artistIds);
          return prior.order('id').range(from, to);
        }, page => { for (const row of page) if (row.artist_id) heardBefore.add(row.artist_id); }, 6)
      : Promise.resolve(null),
    fetchCompleteRows<{ stars: number; is_private: boolean; review_visibility?: unknown }>((from, to) => {
      let q = admin.from('ratings').select('stars, is_private, review_visibility').eq('user_id', targetUserId).gte('created_at', since);
      if (until) q = q.lt('created_at', until);
      return q.order('id').range(from, to);
    }, 3),
    circleAwards(admin, targetUserId, viewerId, since, until),
  ]);
  if (priorError || periodRatings.error || !awards) return NextResponse.json({ error: 'recap_unavailable' }, { status: 503 });
  const newArtists = artistIds.filter((id) => !heardBefore.has(id)).length;
  const flags = targetUserId === viewerId ? DEFAULT_PRIVACY : (await fetchPrivacy(admin, [targetUserId])).get(targetUserId) ?? DEFAULT_PRIVACY;
  const visibleRatings = periodRatings.rows.filter(r => ratingVisibleTo(viewerId, targetUserId, r.is_private, flags, r.review_visibility));
  const avgScore = visibleRatings.length ? Math.round((visibleRatings.reduce((s, r) => s + Number(r.stars), 0) / visibleRatings.length) * 10) / 10 : null;

  const annual = period === 'year' ? yearHighlights(rows, Number(labelRange.start.slice(0, 4)), shiftMs) : undefined;
  if (annual) {
    // Limit the personalized soundtrack payload to the artists in the story.
    annual.artistTracks = Object.fromEntries(topArtists.flatMap(artist => {
      const key = artist.id ?? artist.name;
      return annual.artistTracks[key] ? [[key, annual.artistTracks[key]]] : [];
    }));
  }
  const rankedAlbums = rankRecapAlbums(rows).slice(0, 5);
  const firstAlbum = rankedAlbums[0];
  const recap: RecapData = {
    annual,
    topAlbum: firstAlbum ? { albumId: firstAlbum.albumId, plays: firstAlbum.plays, cover: firstAlbum.cover } : null,
    topAlbums: rankedAlbums, topArtists, topSongs, topGenres, minutes, listeningMs, uniqueArtists, trackCount: rows.length,
    newArtists, avgScore, awards, range: labelRange, daily,
  };
  RECAP_MEMO.delete(memoKey);
  if (RECAP_MEMO.size >= 500) RECAP_MEMO.delete(RECAP_MEMO.keys().next().value!);
  RECAP_MEMO.set(memoKey, { at: Date.now(), body: recap });
  return NextResponse.json(recap);
}

// Awards (lib/monthAwards.ts) this person won in the window, among their own
// circle — themself plus their friends. Same rules as the friend profile's
// Awards tile, just over the recap's period instead of the calendar month.
async function circleAwards(admin: ReturnType<typeof supabaseAdmin>, userId: string, requestingUser: string, since: string, until: string | null): Promise<string[] | null> {
  const [friends, viewer] = await Promise.all([
    fetchCompleteRows((from, to) => admin.from('friendships').select('friend:friend_id(id, name, handle, avatar_url)').eq('user_id', userId).order('friend_id').range(from, to)),
    admin.from('users').select('id, name, handle, avatar_url').eq('id', userId).maybeSingle(),
  ]);
  const self = viewer.data;
  if (!self || friends.error) return null;
  const friendRows = friends.rows;
  const circle: ApiUser[] = [{ id: self.id, name: self.name, handle: self.handle, avatarUrl: self.avatar_url }];
  for (const row of friendRows || []) {
    const f = row.friend as unknown as { id: string; name: string; handle: string; avatar_url: string | null } | null;
    if (f) circle.push({ id: f.id, name: f.name, handle: f.handle, avatarUrl: f.avatar_url });
  }
  const ids = circle.map((u) => u.id);
  // Paged (one request returns at most 1000 rows), each page a fresh query.
  const ev = () => {
    const q = admin.from('listening_events').select('user_id, played_at, duration_ms, genre, track_id, track_title, artist, album_id, release_year').in('user_id', ids).gte('played_at', since);
    return until ? q.lt('played_at', until) : q;
  };
  const rt = () => {
    const q = admin.from('ratings').select('user_id, stars, is_private, review_visibility').in('user_id', ids).gte('created_at', since);
    return until ? q.lt('created_at', until) : q;
  };
  const [plays, scores] = await Promise.all([
    fetchCompleteRows((f, t) => ev().order('id').range(f, t), 6),
    fetchCompleteRows((f, t) => rt().order('id').range(f, t), 6),
  ]);
  if (plays.error || scores.error) return null;
  const events = plays.rows;
  const privacy = await fetchPrivacy(admin, ids);
  const ratings = scores.rows.filter(r => ratingVisibleTo(requestingUser, r.user_id as string, r.is_private as boolean | null, privacy.get(r.user_id as string) ?? DEFAULT_PRIVACY, r.review_visibility));
  return computeMonthAwards(
    (events || []) as AwardEvent[],
    (ratings || []) as { user_id: string; stars: number }[],
    new Map(circle.map((u) => [u.id, u] as const)),
  )
    .filter((a) => a.winner?.id === userId)
    .map((a) => a.label);
}
