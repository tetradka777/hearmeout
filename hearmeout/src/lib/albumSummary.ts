import { supabaseAdmin } from './supabaseAdmin';
import { visitCompletePages } from './supabasePaginate';

export type AlbumSummaryRow = { album_id: string; avg_stars: number; ratings_count: number };
type RatingRow = { album_id: string; stars: number | null; is_private: boolean | null };

const TTL_MS = 30_000;
const MAX_ATTEMPTS = 3;
let memo: { at: number; rows: AlbumSummaryRow[] } | null = null;
let inflight: Promise<AlbumSummaryRow[]> | null = null;
let generation = 0;

// The old album_ratings view does not filter private ratings, and the
// server's service-role client bypasses RLS. Only explicitly public rows
// belong in this shared response, even if a legacy flag is null.
async function refreshAlbumSummary(): Promise<AlbumSummaryRow[]> {
  try {
    const admin = supabaseAdmin();
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const current = generation;
      const totals = new Map<string, { tenths: number; count: number }>();
      const error = await visitCompletePages<RatingRow>((from, to) => {
        if (generation !== current) return Promise.resolve({ data: null, error: { message: 'invalidated' } });
        return admin.from('ratings').select('album_id, stars, is_private')
          .eq('is_private', false).not('stars', 'is', null).order('id').range(from, to);
      }, page => {
        for (const row of page) {
          if (row.is_private !== false || typeof row.stars !== 'number' || !Number.isFinite(row.stars) ||
            row.stars < 0 || row.stars > 5 || !row.album_id) continue;
          const total = totals.get(row.album_id) ?? { tenths: 0, count: 0 };
          total.tenths += Math.round(row.stars * 10);
          total.count++;
          totals.set(row.album_id, total);
        }
      }, 4);
      // One shared scan at a time. If a rating changes during it, every
      // waiter uses the new scan rather than reading or caching old totals.
      if (current !== generation) continue;
      if (error) throw new Error(error);
      const rows = [...totals.keys()].sort().map(album_id => {
        const { tenths, count } = totals.get(album_id)!;
        return { album_id, avg_stars: Math.round(tenths * 10 / count) / 100, ratings_count: count };
      });
      memo = { at: Date.now(), rows };
      return rows;
    }
    throw new Error('summary_invalidated');
  } finally {
    inflight = null;
  }
}

export function albumSummary(): Promise<AlbumSummaryRow[]> {
  if (memo && Date.now() - memo.at < TTL_MS) return Promise.resolve(memo.rows);
  return inflight ??= Promise.resolve().then(refreshAlbumSummary);
}

export function clearAlbumSummary(): void {
  generation++;
  memo = null;
}
