import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { upstreamErrorResponse } from '@/lib/upstreamError';
import { previewFor } from '@/lib/trackPreviewServer';

const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;

export async function GET(request: NextRequest) {
  // Signed-in only: this calls Spotify/Deezer on the server, and an open
  // endpoint let anyone spend the app's shared API quota.
  if (!(await getCurrentUserId())) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const artist = params.get('artist') || '';
  const title = params.get('title') || '';
  const album = params.get('album') || '';
  if (!artist || !title) return NextResponse.json({ error: 'missing_query' }, { status: 400 });

  try {
    const albumId = SPOTIFY_ID.test(album) ? album : '';
    const result = await previewFor(artist, title, albumId);
    if (!result) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    // Deliberately no Cache-Control: an edge cache that only looks at the
    // path (not the query string) would serve one preview for every track.
    return NextResponse.json({ title: result.title, preview: result.preview });
  } catch (err) {
    return upstreamErrorResponse(err, '/api/deezer/preview');
  }
}
