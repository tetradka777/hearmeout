import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { musicEntryAlbum } from '@/lib/musicEntryAlbum';
import { shelfAlbumId, shelfInput, shelfEntry, shelfPage, shelfReadAccess, SHELF_COLUMNS, SHELF_UUID } from '@/lib/albumShelf';

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
export async function GET(req: NextRequest) {
  const viewer = await getCurrentUserId();
  if (!viewer) return json({ error: 'not_registered' }, 401);
  const p = req.nextUrl.searchParams, owner = p.get('userId') ?? viewer;
  const rawFrom = p.get('from') ?? '0', from = Number(rawFrom);
  const album = p.get('albumId');
  if (!SHELF_UUID.test(owner) || !/^\d+$/.test(rawFrom) || !Number.isSafeInteger(from) || from > 100000 || (album !== null && !shelfAlbumId(album))) {
    return json({ error: 'invalid_payload' }, 400);
  }
  try {
    const db = supabaseAdmin();
    if (!await shelfReadAccess(db, viewer, owner)) return json({ error: 'forbidden' }, 403);
    if (album !== null) {
      const { data, error } = await db.from('album_shelf').select(SHELF_COLUMNS).eq('user_id', owner).eq('album_id', shelfAlbumId(album)!).maybeSingle();
      if (error) return json({ error: 'shelf_read_failed' }, 503);
      return json({ item: data ? shelfEntry(data) : null });
    }
    return json(await shelfPage(db, owner, from));
  } catch {
    return json({ error: 'shelf_read_failed' }, 503);
  }
}
export async function PUT(req: NextRequest) {
  const owner = await getCurrentUserId();
  if (!owner) return json({ error: 'not_registered' }, 401);
  const input = shelfInput(await req.json().catch(() => null));
  if (!input) return json({ error: 'invalid_payload' }, 400);
  try {
    // Metadata is resolved server-side from the requested album, never accepted
    // from a client. Updating a format does not mutate prior diary/later rows.
    const album = await musicEntryAlbum(input.albumId);
    if (!album) return json({ error: 'album_not_found' }, 404);
    const { data, error } = await supabaseAdmin().from('album_shelf').upsert({
      user_id: owner, album_id: album.albumId, album_title: album.title.slice(0, 500), artist: album.artist.slice(0, 500),
      cover_url: album.cover?.startsWith('https://') && album.cover.length <= 2048 ? album.cover : null, format: input.format,
    }, { onConflict: 'user_id,album_id' }).select(SHELF_COLUMNS).single();
    if (error || !data) return json({ error: 'shelf_write_failed' }, 503);
    return json({ item: shelfEntry(data) });
  } catch {
    return json({ error: 'shelf_write_failed' }, 503);
  }
}
export async function DELETE(req: NextRequest) {
  const owner = await getCurrentUserId();
  if (!owner) return json({ error: 'not_registered' }, 401);
  const albumId = shelfAlbumId(req.nextUrl.searchParams.get('albumId'));
  if (!albumId) return json({ error: 'invalid_payload' }, 400);
  try {
    const { error } = await supabaseAdmin().from('album_shelf').delete().eq('user_id', owner).eq('album_id', albumId);
    if (error) return json({ error: 'shelf_write_failed' }, 503);
    return json({ ok: true });
  } catch {
    return json({ error: 'shelf_write_failed' }, 503);
  }
}
