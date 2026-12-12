import { peekSpotifyCacheMany } from './spotifyCache';
import { artistCreditStartsWith } from './artistIdentity';

// Joined track credits carry only the first artist's id. Prefer verified names,
// otherwise use a shorter credit only when the same id corroborates it.
export async function labelArtists(top: { id: string | null; name: string }[], rows: { artist_id: string | null; artist: string | null }[]) {
  const ambiguous = top.filter(a => a.id && a.name.includes(', '));
  if (!ambiguous.length) return;
  const key = (id: string | null) => 'sp-artist-raw:v1:' + id;
  const cached = await peekSpotifyCacheMany<{ name: string } | null>(ambiguous.flatMap(a => [key(a.id), 'lead-name:v1:' + a.id]));
  for (const artist of ambiguous) {
    const name = cached.get(key(artist.id))?.payload?.name || cached.get('lead-name:v1:' + artist.id)?.payload?.name;
    if (name) { artist.name = name; continue; }
    for (const row of rows) {
      if (row.artist_id === artist.id && row.artist && row.artist.length < artist.name.length && artistCreditStartsWith(artist.name, row.artist)) artist.name = row.artist;
    }
  }
}
