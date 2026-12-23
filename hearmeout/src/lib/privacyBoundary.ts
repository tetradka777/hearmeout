import type { PrivacyFlags } from './privacy';

// Private ratings may be used for an owner's own personal statistics only.
export function ratingVisibleTo(viewer: string, owner: string, privateRating: boolean | null, flags: PrivacyFlags): boolean {
  return viewer === owner || (privateRating === false && flags.ratingsVisible);
}

export function reviewTargetVisible(
  row: { is_private: boolean | null; review: string | null } | undefined,
  isOwner: boolean, friend: boolean, flags: PrivacyFlags,
): boolean {
  if (!row) return false;
  if (isOwner) return true;
  if (row.is_private !== false) return false;
  return (friend && flags.ratingsVisible) || (flags.publicReviews && typeof row.review === 'string' && !!row.review.trim());
}

export function visibleGroupRatings<T extends { user_id: unknown; is_private?: unknown }>(rows: T[], hidden: ReadonlySet<string> = new Set()): T[] {
  return rows.filter(row => row.is_private === false && !hidden.has(String(row.user_id)));
}