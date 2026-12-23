import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';


export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const admin = supabaseAdmin();
  const base = 'id, item_type, album_id, track_index, title, artist, cover_url, created_at';
  const read = (cols: string) => admin.from('listen_later').select(cols).eq('user_id', userId).order('created_at', { ascending: false });
  // Reminders need migration 035; without it the list comes without them
  // (remindReady: false hides the bell).

  let { data, error } = await read(`${base}, remind_at, remind_every`);
  if (error && /remind_/.test(error.message)) {

    ({ data, error } = await read(base));
  }
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  const items = ((data || []) as unknown as Record<string, unknown>[]).map((r) => ({
    id: r.id, type: r.item_type, albumId: r.album_id, trackIndex: r.track_index, title: r.title, artist: r.artist, cover: r.cover_url, createdAt: r.created_at,
    remindAt: r.remind_at ?? null, remindEvery: r.remind_every ?? null,
  }));
  return NextResponse.json({ items, remindReady: false });
}

// Adding entries is retired, existing entries remain available for export/deletion.
export async function POST() { return NextResponse.json({ error: 'feature_retired' }, { status: 410 }); }

// Remove all (spec 13.20 "Remove all N saved items?").
export async function DELETE() {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const admin = supabaseAdmin();
  const { error } = await admin.from('listen_later').delete().eq('user_id', userId);
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
