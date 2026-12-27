// Recap and the "most played" queue display counts. Only use time to
// break a tie. Stats and the annual minutes chapter rank time separately.
type PlayTotal = { plays: number; ms: number };
export function byMostPlayed(a: PlayTotal, b: PlayTotal) {
  return b.plays - a.plays || b.ms - a.ms;
}

export function rankRecapAlbums(rows: {
  album_id: string | null; cover_url: string | null; duration_ms: number | null;
  album?: string | null; artist?: string | null;
}[]) {
  const albums = new Map<string, {
    albumId: string; cover: string | null; title: string | null; artist: string | null; plays: number; ms: number;
  }>();
  for (const row of rows) {
    if (!row.album_id) continue;
    const album = albums.get(row.album_id) ?? {
      albumId: row.album_id, cover: null, title: null, artist: null, plays: 0, ms: 0,
    };
    album.plays++;
    album.ms += row.duration_ms || 0;
    album.cover ||= row.cover_url;
    album.title ||= row.album || null;
    album.artist ||= row.artist || null;
    albums.set(row.album_id, album);
  }
  return [...albums.values()].sort(byMostPlayed);
}

export function leadingAlbum(rows: Parameters<typeof rankRecapAlbums>[0]) {
  const first = rankRecapAlbums(rows)[0];
  return first ? { albumId: first.albumId, cover: first.cover, plays: first.plays } : null;
}

// Largest remainder: rounding the complete distribution still adds to 100.
export function percentageShares(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((n) => n / total * 100);
  const shares = raw.map(Math.floor);
  const order = raw.map((n, i) => ({ i, remainder: n - shares[i] })).sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  const remaining = 100 - shares.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < remaining; i++) shares[order[i].i]++;
  return shares;
}
