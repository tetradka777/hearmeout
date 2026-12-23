import { isReviewTagId, MAX_REVIEW_TAGS } from './reviewTags';

const record = (input: unknown): input is Record<string, unknown> => !!input && typeof input === 'object' && !Array.isArray(input);
export function validRatingValue(input: unknown): input is number {
  return typeof input === 'number' && Number.isFinite(input) && input >= .1 && input <= 5 && Math.abs(input * 10 - Math.round(input * 10)) < 1e-8;
}
const validAlbum = (input: unknown): input is string => typeof input === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(input);
export function albumRatingWrite(input: unknown) {
  if (!record(input) || !validAlbum(input.albumId) || !validRatingValue(input.stars) || (input.reviewVisibility !== 'public' && input.reviewVisibility !== 'friends') || (input.publishLegacy != null && typeof input.publishLegacy !== 'boolean') || Object.hasOwn(input,'isPrivate')) return null;
  if (input.review != null && typeof input.review !== 'string') return null;
  const review = typeof input.review === 'string' ? input.review.trim() || null : null;
  if (review && review.length > 2000) return null;
  if (input.tags != null && (!Array.isArray(input.tags) || input.tags.some(tag => typeof tag !== 'string' || !isReviewTagId(tag)))) return null;
  const tags = Array.isArray(input.tags) ? [...new Set(input.tags as string[])] : [];
  if (tags.length > MAX_REVIEW_TAGS) return null;
  return { albumId: input.albumId, stars: input.stars, review, tags, reviewVisibility: input.reviewVisibility as 'public' | 'friends', publishLegacy: input.publishLegacy === true };
}
export function trackRatingWrite(input: unknown) {
  if (!record(input) || !validAlbum(input.albumId) || typeof input.trackNumber !== 'number' || !Number.isInteger(input.trackNumber) || input.trackNumber < 1 || input.trackNumber > 500 || typeof input.title !== 'string' || !input.title.trim() || input.title.length > 300 || !Object.hasOwn(input, 'stars') || (input.stars !== null && !validRatingValue(input.stars))) return null;
  return { albumId: input.albumId, trackNumber: input.trackNumber, title: input.title.trim(), stars: input.stars as number | null };
}
const repeats = new Set(['day','week','month']);
export function reminderWrite(input: unknown, now = Date.now()) {
  if (!record(input) || !Object.hasOwn(input,'remindAt')) return null;
  if (input.remindAt === null && input.every == null) return { remindAt: null, every: null };
  if (typeof input.remindAt !== 'string') return null;
  const at = Date.parse(input.remindAt);
  if (!Number.isFinite(at) || at < now - 60000 || at > now + 366 * 86400000) return null;
  if (input.every != null && (typeof input.every !== 'string' || !repeats.has(input.every))) return null;
  return { remindAt: new Date(at).toISOString(), every: typeof input.every === 'string' ? input.every : null };
}
export const MAX_IMPORT_FILES = 50;
export const MAX_IMPORT_FILE_BYTES = 40 * 1024 * 1024;
export const MAX_IMPORT_TOTAL_BYTES = 42 * 1024 * 1024;
export function importUploadAllowed(sizes: readonly number[]) {
  return sizes.length > 0 && sizes.length <= MAX_IMPORT_FILES && sizes.every(n => Number.isSafeInteger(n) && n > 0 && n <= MAX_IMPORT_FILE_BYTES)
    && sizes.reduce((sum,n) => sum+n,0) <= MAX_IMPORT_TOTAL_BYTES;
}