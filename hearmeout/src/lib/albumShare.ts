export const SHARE_TARGET_LIMIT = 20;
const ALBUM_SHARES_PER_HOUR = 40;

export function selectShareTargets(picked: string[], id: string): string[] {
  return picked.includes(id) ? picked.filter(x => x !== id) :
    picked.length >= SHARE_TARGET_LIMIT ? picked : [...picked, id];
}

export function planAlbumShare(to: unknown, friends: Set<string>, albumId: string,
  recent: { user_id: unknown; payload: unknown }[]) {
  const valid = Array.isArray(to) ? [...new Set(to.filter((id): id is string =>
    typeof id === 'string' && friends.has(id)))].slice(0, SHARE_TARGET_LIMIT) : [];
  const previously = new Set(recent.filter(row =>
    (row.payload as { albumId?: string } | null)?.albumId === albumId).map(row => row.user_id));
  const targets = valid.filter(id => !previously.has(id));
  return { targets, already: valid.length - targets.length,
    tooMany: targets.length > 0 && recent.length + targets.length > ALBUM_SHARES_PER_HOUR };
}

export function readShareReceipt(receipt: unknown, requested: number): number | 'already' | null {
  if (!receipt || typeof receipt !== 'object') return null;
  const { sent, already } = receipt as { sent?: unknown; already?: unknown };
  if (typeof sent !== 'number' || !Number.isInteger(sent) || sent < 0 || sent > requested) return null;
  if (sent > 0) return sent;
  return already === requested && requested > 0 ? 'already' : null;
}
