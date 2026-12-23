import type { RatingRecord } from './types';

/** Legal album/track ratings are 1–50 integer tenths; zero is the unset state. */
export function adjustRating(value: number, tenths: number): number {
  return Math.max(1, Math.min(50, Math.round((Number.isFinite(value) ? value : 0) * 10) + tenths)) / 10;
}
export function pointerRating(clientX: number, left: number, width: number): number {
  if (!(width > 0) || !Number.isFinite(clientX)) return 0.1;
  return adjustRating(0, Math.round((clientX - left) / width * 50));
}
export function ratingVisibility(existing: { isPrivate?: boolean } | undefined): boolean {
  return existing?.isPrivate === true;
}
// An incomplete history cannot safely seed an editor that replaces the whole review.
export function validRatingHistory(rows: unknown): rows is RatingRecord[] {
  return Array.isArray(rows) && rows.every(r => r && typeof r.albumId === 'string' && r.albumId.length > 0
    && Number.isFinite(r.stars) && r.stars > 0 && r.stars <= 5 && typeof r.isPrivate === 'boolean'
    && (r.reviewVisibility == null || r.reviewVisibility === 'public' || r.reviewVisibility === 'friends')
    && (r.review === null || typeof r.review === 'string') && typeof r.createdAt === 'string'
    && Array.isArray(r.tags) && r.tags.every((tag: unknown) => typeof tag === 'string')
    && (r.previousStars == null || Number.isFinite(r.previousStars)));
}

// A touch-down alone may be the beginning of a vertical scroll. Apply a
// score only once the direction is horizontal, or when a tap is released.
export function shouldApplyRatingPointer(pointerType: string, axis: 'x' | 'y' | null, released: boolean): boolean {
  return pointerType !== 'touch' || axis === 'x' || (released && axis === null);
}
