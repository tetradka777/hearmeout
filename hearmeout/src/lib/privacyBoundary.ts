import type { PrivacyFlags } from './privacy';
import type { SupabaseClient } from '@supabase/supabase-js';

export type ReviewVisibility = 'public' | 'friends';
export type ReviewRow = { is_private: boolean | null; review: string | null; review_visibility?: unknown };
export const explicitReviewAudience = (value: unknown): value is ReviewVisibility => value === 'public' || value === 'friends';

// Legacy rows retain their historical profile switch and private score flag.
// New scores are public, independently of the written review audience.
export function ratingVisibleTo(viewer: string, owner: string, privateRating: boolean | null, flags: PrivacyFlags, reviewVisibility?: unknown): boolean {
  return viewer === owner || (privateRating === false && (explicitReviewAudience(reviewVisibility) || flags.ratingsVisible));
}

// For review text, tags and attached conversation. Legacy behavior is
// unchanged, except a reciprocal friendship is required for friend access.
export function reviewTargetVisible(row: ReviewRow | undefined, isOwner: boolean, friend: boolean, flags: PrivacyFlags): boolean {
  if (!row) return false;
  if (isOwner) return true;
  if (row.is_private !== false) return false;
  if (row.review_visibility === 'friends') return friend;
  if (row.review_visibility === 'public') return true;
  if (row.review_visibility != null) return false;
  return (friend && flags.ratingsVisible) || (flags.publicReviews && typeof row.review === 'string' && !!row.review.trim());
}

export function trackScoreVisible(isPublic: unknown, flags: PrivacyFlags): boolean {
  return isPublic === true || (isPublic == null && flags.ratingsVisible);
}

export function visibleGroupRatings<T extends { user_id: unknown; is_private?: unknown; review_visibility?: unknown }>(rows: T[], hidden: ReadonlySet<string> = new Set()): T[] {
  return rows.filter(row => row.is_private === false && (explicitReviewAudience(row.review_visibility) || !hidden.has(String(row.user_id))));
}

// Query both edges: a request, unilateral edge or stale blocked pair never
// entitles the viewer to a friends-only review. Failed relationship reads
// deny third-party review content, including public content for blocked users.
export async function reviewRelationships(admin: SupabaseClient, viewerId: string | null | undefined, ownerIds: string[]) {
  const others = [...new Set(ownerIds)].filter(id => id && id !== viewerId);
  const none = { mutual: new Set<string>(), blocked: new Set<string>(), failed: false };
  if (!viewerId || !others.length) return none;
  const [out, incoming, blocksOut, blocksIn] = await Promise.all([
    admin.from('friendships').select('friend_id').eq('user_id', viewerId).in('friend_id', others),
    admin.from('friendships').select('user_id').eq('friend_id', viewerId).in('user_id', others),
    admin.from('user_blocks').select('blocked_id').eq('user_id', viewerId).in('blocked_id', others),
    admin.from('user_blocks').select('user_id').eq('blocked_id', viewerId).in('user_id', others),
  ]);
  if (out.error || incoming.error || blocksOut.error || blocksIn.error || !Array.isArray(out.data) || !Array.isArray(incoming.data) || !Array.isArray(blocksOut.data) || !Array.isArray(blocksIn.data)) return {...none, failed: true};
  const outgoing = new Set((out.data || []).map(r => String(r.friend_id)));
  const blocked = new Set([...(blocksOut.data || []).map(r => String(r.blocked_id)), ...(blocksIn.data || []).map(r => String(r.user_id))]);
  return { mutual: new Set((incoming.data || []).map(r => String(r.user_id)).filter(id => outgoing.has(id) && !blocked.has(id))), blocked, failed: false };
}
export function canReadReview(row: ReviewRow, owner: string, viewer: string | null | undefined, flags: PrivacyFlags, relation: Awaited<ReturnType<typeof reviewRelationships>>): boolean {
  return owner === viewer || (!relation.failed && !relation.blocked.has(owner) && reviewTargetVisible(row,false,relation.mutual.has(owner),flags));
}
