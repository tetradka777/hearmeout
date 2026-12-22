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