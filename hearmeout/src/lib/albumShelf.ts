import type { SupabaseClient } from '@supabase/supabase-js';
import { ALBUMS } from './data';
import { shelfEditionKey } from './albumShelfSearch';

export const SHELF_FORMATS = ['vinyl', 'cd', 'cassette', 'other'] as const;
export type ShelfFormat = (typeof SHELF_FORMATS)[number];
export type ShelfEntry = {
  albumId: string; title: string; artist: string; cover: string | null;
  format: ShelfFormat; createdAt: string;
};
export type ShelfPage = { items: ShelfEntry[]; total: number; next: number | null };
export const SHELF_UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const SHELF_COLUMNS = 'album_id,album_title,artist,cover_url,format,created_at';
export const SHELF_PAGE_SIZE = 24;

// Known catalog IDs and their provider aliases always refer to the same entry.
export function shelfAlbumId(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const known = ALBUMS.find(a => a.id === raw || a.spotifyId === raw);
  if (known) return ALBUMS.find(a => shelfEditionKey(a) === shelfEditionKey(known))?.id ?? known.id;
  return /^[a-zA-Z0-9]{22}$/.test(raw) ? raw : null;
}
export function shelfInput(body: unknown): { albumId: string; format: ShelfFormat } | null {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => k !== 'format' && k !== 'albumId')) return null;
  const b = body as Record<string, unknown>, id = shelfAlbumId(b.albumId);
  if (!id || !SHELF_FORMATS.some(format => format === b.format)) return null;
  return { albumId: id, format: b.format as ShelfFormat };
}
export function shelfEntry(row: Record<string, unknown>): ShelfEntry {
  return {
    albumId: row.album_id as string, title: row.album_title as string, artist: row.artist as string,
    cover: typeof row.cover_url === 'string' && row.cover_url.startsWith('https://') ? row.cover_url : null,
    format: row.format as ShelfFormat, createdAt: row.created_at as string,
  };
}
// Fresh reads on every request: neither cached friendship nor one-way pending
// relationships grant access to a closed shelf. A block overrides open profile.
export async function shelfReadAccess(db: SupabaseClient, viewerId: string | null, ownerId: string): Promise<boolean> {
  if (viewerId === ownerId) return true;
  const owner = await db.from('users').select('is_open_profile').eq('id', ownerId).maybeSingle();
  if (owner.error) throw new Error('shelf_read_failed');
  if (!owner.data) return false;
  if (!viewerId) return owner.data.is_open_profile === true;
  const [blockA, blockB] = await Promise.all([
    db.from('user_blocks').select('blocked_id').eq('user_id', viewerId).eq('blocked_id', ownerId).maybeSingle(),
    db.from('user_blocks').select('blocked_id').eq('user_id', ownerId).eq('blocked_id', viewerId).maybeSingle(),
  ]);
  if (blockA.error || blockB.error) throw new Error('shelf_read_failed');
  if (blockA.data || blockB.data) return false;
  if (owner.data.is_open_profile === true) return true;
  const [outward, inward] = await Promise.all([
    db.from('friendships').select('user_id').eq('user_id', viewerId).eq('friend_id', ownerId).maybeSingle(),
    db.from('friendships').select('user_id').eq('user_id', ownerId).eq('friend_id', viewerId).maybeSingle(),
  ]);
  if (outward.error || inward.error) throw new Error('shelf_read_failed');
  return !!(outward.data && inward.data);
}
export async function shelfPage(db: SupabaseClient, ownerId: string, from = 0): Promise<ShelfPage> {
  const { data, count, error } = await db.from('album_shelf').select(SHELF_COLUMNS, { count: 'exact' }).eq('user_id', ownerId)
    .order('created_at', { ascending: false }).order('album_id').range(from, from + SHELF_PAGE_SIZE - 1);
  if (error || !data || count === null) throw new Error('shelf_read_failed');
  const items = data.map(shelfEntry);
  return { items, total: count, next: from + items.length < count && items.length ? from + items.length : null };
}
