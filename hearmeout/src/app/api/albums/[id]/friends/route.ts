import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import { ratingVisibleTo, reviewRelationships } from '@/lib/privacyBoundary';
import { DEFAULT_PRIVACY, fetchPrivacy } from '@/lib/privacy';

// Your friends' scores for one album ("Friends who rated", "your circle"
// average on the album page). Replaces a direct browser read of `ratings`.
// Skips private ratings and friends who turned off "Ratings visible to
// friends".
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const { id } = await context.params;
  const admin = supabaseAdmin();
  const { data: fr } = await admin.from('friendships').select('friend_id').eq('user_id', userId);
  const friendIds = (fr || []).map((r) => r.friend_id as string);
  if (!friendIds.length) return NextResponse.json({ ratings: [] });
  const [{ data, error }, privacy] = await Promise.all([
    admin.from('ratings').select('user_id, stars, is_private, review_visibility').eq('album_id', id).in('user_id', friendIds),
    fetchPrivacy(admin, friendIds),
  ]);
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  const relations = await reviewRelationships(admin,userId,friendIds);
  const ratings = (data || [])
    .filter((r) => !relations.failed && relations.mutual.has(String(r.user_id)) && ratingVisibleTo(userId,String(r.user_id),r.is_private,privacy.get(String(r.user_id)) ?? DEFAULT_PRIVACY,r.review_visibility))
    .map((r) => ({ userId: r.user_id as string, stars: Number(r.stars) }));
  return NextResponse.json({ ratings });
}
