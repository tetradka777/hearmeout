// Static catalog arrays in AppContext are immutable references. A weakly
// held index amortizes lookups across every shelf/history hook without
// retaining replaced catalogs or indexing any account-owned live albums.
type CatalogEntry = { id: string; spotifyId?: string };
type Index = { id: Map<string, CatalogEntry>; ref: Map<string, CatalogEntry> };
const indexes = new WeakMap<readonly CatalogEntry[], Index>();

function indexFor(items: readonly CatalogEntry[]): Index {
  const found = indexes.get(items);
  if (found) return found;
  const id = new Map<string, CatalogEntry>();
  const ref = new Map<string, CatalogEntry>();
  for (const album of items) {
    if (!id.has(album.id)) id.set(album.id, album);
    if (!ref.has(album.id)) ref.set(album.id, album);
    if (album.spotifyId && !ref.has(album.spotifyId)) ref.set(album.spotifyId, album);
  }
  const created = {id, ref};
  indexes.set(items, created);
  return created;
}

export function albumById<T extends CatalogEntry>(items: readonly T[], id: string): T | undefined {
  return indexFor(items).id.get(id) as T | undefined;
}

export function albumByReference<T extends CatalogEntry>(items: readonly T[], ref: string): T | undefined {
  return indexFor(items).ref.get(ref) as T | undefined;
}
