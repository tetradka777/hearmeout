export function parseQueueSkips(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw || '[]');
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
  } catch { return []; }
}

export function unratedQueue<T extends { albumId: string }>(
  queue: T[], ratings: { albumId: string }[], albums: { id: string; spotifyId?: string | null }[],
  skipped: string[], completed: string[] = [],
): T[] {
  const aliases = new Map(albums.map(a => [a.id, a.spotifyId]));
  const excluded = new Set([...skipped, ...completed]);
  for (const { albumId } of ratings) {
    excluded.add(albumId);
    const alias = aliases.get(albumId);
    if (alias) excluded.add(alias);
  }
  return queue.filter(q => !excluded.has(q.albumId));
}
