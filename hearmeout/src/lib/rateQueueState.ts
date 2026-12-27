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

// Keep the selected row while it exists. If it is rated or skipped, advance in
// the previous order rather than unexpectedly jumping back to the first album.
export function queueFocus(ids: string[], selected: string | null, previous: string[]): string | null {
  if (!ids.length) return null;
  if (selected && ids.includes(selected)) return selected;
  const index = selected ? previous.indexOf(selected) : -1;
  if (index >= 0) {
    for (const id of previous.slice(index + 1)) if (ids.includes(id)) return id;
    for (const id of previous.slice(0,index).reverse()) if (ids.includes(id)) return id;
  }
  return ids[0];
}
