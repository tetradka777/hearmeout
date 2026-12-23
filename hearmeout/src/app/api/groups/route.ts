import { groupActivity } from '@/lib/groupActivity';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import { handleIlikePattern } from '@/lib/slug';
import { isFriendOf } from '@/lib/userProfile';
import { fetchCompleteRows, visitCompletePages } from '@/lib/supabasePaginate';
import { ratingVisibleTo, reviewRelationships } from '@/lib/privacyBoundary';
import { DEFAULT_PRIVACY, fetchPrivacy } from '@/lib/privacy';
import { readGroupCovers } from '@/lib/groupCover';
import type { GroupSummary } from '@/lib/types';

export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });

  const admin = supabaseAdmin();
  const { data: memberships, error } = await admin.from('group_members').select('group_id').eq('user_id', userId);
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  const groupIds = (memberships || []).map((m) => m.group_id as string);
  if (!groupIds.length) return NextResponse.json([]);

  const [{ data: groups }, memberPage] = await Promise.all([
    admin.from('groups').select('id, name, created_at').in('id', groupIds),
    fetchCompleteRows((from, to) => admin.from('group_members').select('group_id, user_id').in('group_id', groupIds).order('group_id').order('user_id').range(from, to)),
  ]);

  if (memberPage.error) return NextResponse.json({ error: 'request_failed' }, { status: 503 });
  const allMembers = memberPage.rows;
  const allMemberIds = [...new Set((allMembers || []).map((m) => m.user_id as string))];
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  // vGroups() list cards show the member avatar row and "Listened most this
  // week: {name} · {hours}h" — both missing before, even though the data
  // (users + this-week listening_events) is the same the group detail page
  // already fetches per group.
  // Paged: one request returns at most 1000 rows, which cut active groups'
  // hours short.
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const hoursByUser = new Map<string, number>();
  const [{ data: users }, weekError, ratingsPage, { data: votes }, privacy, covers] = await Promise.all([
    admin.from('users').select('id, name, handle, avatar_url').in('id', allMemberIds),
    visitCompletePages((f, t) => admin.from('listening_events').select('user_id, duration_ms').in('user_id', allMemberIds).gte('played_at', since).order('id').range(f, t), page => {
      for (const event of page) {
        const id = event.user_id as string;
        hoursByUser.set(id, (hoursByUser.get(id) || 0) + (event.duration_ms || 0));
      }
    }, 3),
    fetchCompleteRows((f, t) => admin.from('ratings').select('user_id, album_id, stars, created_at, is_private, review_visibility').in('user_id', allMemberIds).gte('created_at', monthAgo).order('id').range(f, t)),
    admin.from('group_votes').select('group_id, candidate_id').in('group_id', groupIds).eq('month_key', monthKey),
    fetchPrivacy(admin, allMemberIds),
    readGroupCovers(admin, groupIds),
  ]);
  if (weekError || ratingsPage.error) return NextResponse.json({ error: 'request_failed' }, { status: 503 });
  const monthRatings = ratingsPage.rows;
  // Ratings others may see: not "keep private", and the person's "ratings
  // visible to friends" switch on (your own always count).
  const relations=await reviewRelationships(admin,userId,allMemberIds);
  const visibleRatings = (monthRatings || []).filter(r => r.is_private===false && (r.user_id===userId || (!relations.failed && !relations.blocked.has(String(r.user_id)) && ratingVisibleTo(userId,String(r.user_id),r.is_private,privacy.get(String(r.user_id))??DEFAULT_PRIVACY,r.review_visibility))));
  const userById = new Map((users || []).map((u) => [u.id as string, { id: u.id as string, name: u.name as string, handle: u.handle as string, avatarUrl: u.avatar_url as string | null }]));
  const activity = groupActivity(visibleRatings, visibleRatings, since);
  const summaries: GroupSummary[] = [];
  for (const g of groups || []) {
    const memberIds = (allMembers || []).filter((m) => m.group_id === g.id).map((m) => m.user_id as string);
    const { count, coverAlbumIds, recent: recentRows } = activity(memberIds);
    const members = memberIds.map((id) => userById.get(id)).filter((u): u is NonNullable<typeof u> => !!u);
    const ranked = members
      .map((user) => ({ user, hours: Math.round(((hoursByUser.get(user.id) || 0) / 3600000) * 10) / 10 }))
      .sort((a, b) => b.hours - a.hours);
    const topListener = ranked.length && ranked[0].hours > 0 ? ranked[0] : null;
    const tally = new Map<string, number>();
    for (const v of votes || []) if (v.group_id === g.id) tally.set(v.candidate_id as string, (tally.get(v.candidate_id as string) || 0) + 1);
    const leadingVote = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const recent = recentRows
      .map((r) => ({ user: userById.get(r.user_id as string)!, albumId: r.album_id as string, stars: Number(r.stars), at: r.created_at as string }))
      .filter((r) => !!r.user);
    const hoursWeek = Math.round(ranked.reduce((s, x) => s + x.hours, 0));
    summaries.push({ id: g.id, name: g.name, memberCount: memberIds.length, newPlays: count || 0, createdAt: g.created_at as string, members, topListener, coverAlbumIds, hoursWeek, leadingVote, recent, cover: covers.get(g.id) ?? null });
  }
  return NextResponse.json(summaries);
}

export async function POST(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  // Spec 6.6 "New group" modal: name 2–30 characters, optional first invite.
  if (name.length < 2 || name.length > 30) return NextResponse.json({ error: 'name_length' }, { status: 400 });
  const rawInvite = typeof body?.firstInvite === 'string' ? body.firstInvite.trim() : '';

  const admin = supabaseAdmin();

  // Resolve the optional first invitee before creating anything, so an
  // unknown handle doesn't leave a half-made group behind.
  let inviteeId: string | null = null;
  if (rawInvite) {
    const { data: target } = await admin.from('users').select('id').ilike('handle', handleIlikePattern(rawInvite)).maybeSingle();
    if (!target) return NextResponse.json({ error: 'invite_not_found' }, { status: 404 });
    // Same rule as adding members later: friends only.
    if (target.id !== userId && !(await isFriendOf(admin, userId, target.id))) return NextResponse.json({ error: 'invite_not_friends' }, { status: 403 });
    if (target.id !== userId) inviteeId = target.id;
  }

  const { data: group, error } = await admin.from('groups').insert({ name, created_by: userId }).select('id, name').single();
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });

  const rows = [{ group_id: group.id, user_id: userId }, ...(inviteeId ? [{ group_id: group.id, user_id: inviteeId }] : [])];
  const { error: memberErr } = await admin.from('group_members').insert(rows);
  if (memberErr) return NextResponse.json({ error: 'request_failed' }, { status: 500 });

  return NextResponse.json({ id: group.id, name: group.name });
}
