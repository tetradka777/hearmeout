import type { SupabaseClient } from '@supabase/supabase-js';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const reports = ['user', 'content', 'copyright', 'illegal'];
const requests = ['access', 'correct', 'restrict', 'object', 'erase', 'appeal', 'withdraw'];

type TrustAction =
  | { action: 'block' | 'unblock'; userId: string }
  | { action: 'export' }
  | { action: 'request' | 'report'; kind: string; details: string; userId: string | null };

export function parseTrustAction(input: unknown, owner: string): TrustAction | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { action, userId, kind, details } = input as Record<string, unknown>;
  const only = (...keys: string[]) => Object.keys(input).every(k => k === 'action' || keys.includes(k));
  if (action === 'export') return only() ? { action } : null;
  if (userId !== undefined && (typeof userId !== 'string' || !uuid.test(userId) || userId.toLowerCase() === owner.toLowerCase())) return null;
  if (action === 'block' || action === 'unblock') {
    return typeof userId === 'string' && only('userId') ? { action, userId: userId.toLowerCase() } : null;
  }
  if (action !== 'request' && action !== 'report') return null;
  if (!only('kind', 'userId', 'details') || typeof details !== 'string' || typeof kind !== 'string') return null;
  if (action === 'request' ? userId !== undefined || !requests.includes(kind) : !reports.includes(kind)) return null;
  const text = details.trim();
  if (text.length < 10 || text.length > 3000 || text.includes('\0')) return null;
  return { action, kind, details: text, userId: typeof userId === 'string' ? userId.toLowerCase() : null };
}

// Keep both projections explicit. Never return credentials, provider media, notification
// payloads, third-party IDs or moderation notes, even if the storage schema changes.
const sections = [
  ['users', 'id', 'id', 'name handle created_at language region design mode palette is_open_profile discoverable ratings_visible public_reviews share_live ticker_enabled motion_enabled time_format week_start notify_releases_mine notify_releases_popular'],
  ['connections', 'user_id', 'provider', 'provider created_at'],
  ['ratings', 'user_id', 'id', 'album_id stars previous_stars review tags is_private review_visibility created_at'],
  ['track_ratings', 'user_id', 'id', 'album_id track_id stars is_public created_at updated_at'],
  ['listening_events', 'user_id', 'id', 'played_at source track_id album_id duration_ms'],
  ['diary_entries', 'user_id', 'id', 'album_id moment note mood listened_on visibility created_at updated_at'],
  ['social_comments', 'user_id', 'id', 'body created_at'],
  ['social_reactions', 'user_id', 'target,kind', 'kind created_at'],
  ['artist_follows', 'user_id', 'artist_id', 'artist_id created_at'],
  ['loved_items', 'user_id', 'id', 'item_id item_type created_at'],
  ['album_shelf', 'user_id', 'album_id', 'album_id format created_at'],
  ['wishlist', 'user_id', 'id', 'album_id created_at'],
  ['listen_later', 'user_id', 'id', 'item_type album_id track_index remind_at remind_every created_at'],
  ['release_reminders', 'user_id', 'id', 'album_id created_at sent_at'],
  ['profile_soundtracks', 'user_id', 'user_id', 'deezer_track_id'],
  ['concert_attendance', 'user_id', 'id', 'artist venue city show_date status'],
  ['group_members', 'user_id', 'group_id', 'joined_at muted'],
  ['group_votes', 'voter_id', 'group_id,month_key', 'month_key created_at'],
  ['album_swaps', 'user_a', 'id', 'note_a score_a reaction_a finished_a created_at'],
  ['album_swaps', 'user_b', 'id', 'note_b score_b reaction_b finished_b created_at'],
  ['hmo_ack', 'user_id', 'revision,purpose', 'purpose edition decision recorded_at digest'],
  ['hmo_art_choices', 'user_id', 'id', 'purpose edition decision recorded_at digest'],
  ['trust_tickets', 'user_id', 'id', 'id kind status created_at'],
] as const;

export class AssistedExportRequired extends Error {}

export async function exportTrustData(db: SupabaseClient, owner: string) {
  if (!uuid.test(owner)) throw new Error('invalid_session');
  const data: Record<string, Record<string, unknown>[]> = {};
  const pageSize = 500;
  let budget = 12 * 1024 * 1024;
  for (const [table, column, order, projection] of sections) {
    const records = data[table] ??= [];
    const fields = projection.split(' ');
    for (let offset = 0; ; offset += pageSize) {
      if (offset >= 100000) throw new AssistedExportRequired();
      let query = db.from(table).select([column, ...fields].join(',')).eq(column, owner);
      for (const key of order.split(',')) query = query.order(key);
      const { data: rows, error } = await query.range(offset, offset + pageSize - 1);
      if (error || !rows) throw new Error('export_unavailable');
      for (const row of rows as unknown as Record<string, unknown>[]) {
        if (row[column] !== owner) throw new Error('wrong_owner');
        const record = Object.fromEntries(fields.map(key => [key, row[key]]));
        budget -= Buffer.byteLength(JSON.stringify(record)) + 1;
        if (budget < 0) throw new AssistedExportRequired();
        records.push(record);
      }
      if (rows.length < pageSize) break;
    }
  }
  return { generatedAt: new Date().toISOString(), format: 'hearmeout-personal-data/1', data };
}
