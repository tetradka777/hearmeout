import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { canViewProfileData, fetchIsOpenProfile } from '@/lib/userProfile';
import { previewById, previewFor } from '@/lib/trackPreviewServer';

const userIdPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

export async function GET(request: Request) {
  const viewer = await getCurrentUserId();
  const id = new URL(request.url).searchParams.get('id') ?? viewer;
  if (!id || !userIdPattern.test(id)) return NextResponse.json({ track: null });
  const admin = supabaseAdmin();
  const { data: row, error } = await admin.from('profile_soundtracks').select('title,artist,deezer_track_id').eq('user_id', id).maybeSingle();
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (!row) return NextResponse.json({ track: null });

  if (id !== viewer) {
    const allowed = await (viewer ? canViewProfileData(admin, id, viewer) : fetchIsOpenProfile(admin, id));
    if (!allowed) return NextResponse.json({ track: null });
  }
  const clip = id === viewer ? null : await previewById(row.deezer_track_id).catch(() => null);
  return NextResponse.json({ track: { title: row.title, artist: row.artist, preview: clip?.preview ?? null } }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function PUT(request: Request) {
  const id = await getCurrentUserId();
  if (!id) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const input = await request.json().catch(() => null);
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  const artist = typeof input?.artist === 'string' ? input.artist.trim() : '';
  if (!title || !artist || title.length > 200 || artist.length > 200) {
    return NextResponse.json({ error: 'invalid_track' }, { status: 400 });
  }
  try {
    const clip = await previewFor(artist, title, '');
    if (!clip) return NextResponse.json({ error: 'no_preview' }, { status: 422 });
    const { error } = await supabaseAdmin().from('profile_soundtracks').upsert({
      user_id: id, title, artist, deezer_track_id: clip.id,
    });
    if (error) throw error;
    return NextResponse.json({ track: { title, artist, preview: null } });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}

export async function DELETE() {
  const id = await getCurrentUserId();
  if (!id) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const { error } = await supabaseAdmin().from('profile_soundtracks').delete().eq('user_id', id);
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  return NextResponse.json({ track: null });
}
