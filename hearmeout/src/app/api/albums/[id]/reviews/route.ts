import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import { canReadReview, reviewRelationships } from '@/lib/privacyBoundary';
import { DEFAULT_PRIVACY, fetchPrivacy } from '@/lib/privacy';

// Written reviews of an album (album page). Replaces a direct browser read
// of `ratings` with the public anon key. Never returns private ratings; a
// reviewer who turned off "Public reviews" is only shown to their friends
// (and themselves).
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const viewerId = await getCurrentUserId();
  const { id } = await context.params;
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('ratings')
    .select('user_id, stars, review, tags, created_at, is_private, review_visibility, users(name, handle, avatar_url)')
    .eq('album_id', id)
    .not('review', 'is', null)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  const rows = (data || []).filter((r) => typeof r.review === 'string' && r.review.trim());

  const privacy = await fetchPrivacy(admin, rows.map((r) => r.user_id as string));
  const relations = await reviewRelationships(admin, viewerId, rows.map(r => String(r.user_id)));

  const reviews = rows
    .filter((r) => {
      const uid = r.user_id as string;
      return canReadReview(r,uid,viewerId,privacy.get(uid) ?? DEFAULT_PRIVACY,relations);
    })
    .map((r) => {
      const u = r.users as unknown as { name: string; handle: string; avatar_url: string | null } | null;
      return { stars: Number(r.stars), review: r.review as string, tags: Array.isArray(r.tags) ? (r.tags as string[]) : [], createdAt: r.created_at as string, user: { id: r.user_id as string, name: u?.name ?? '', handle: u?.handle ?? '', avatarUrl: u?.avatar_url ?? null } };
    });
  return NextResponse.json({ reviews }, {headers:{'Cache-Control':'private, no-store'}});
}
