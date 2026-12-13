import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { concertAttendanceInput } from '@/lib/concertAttendance';

const columns = 'id,artist,city,venue,show_date,status';
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) return json({ error: 'not_registered' }, 401);
  const { data, error } = await supabaseAdmin().from('concert_attendance')
    .select(columns).eq('user_id', userId).order('show_date', { ascending: false }).order('id');
  return error ? json({ error: 'read_failed' }, 500) : json(data);
}

export async function PUT(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return json({ error: 'not_registered' }, 401);
  const entry = concertAttendanceInput(await request.json().catch(() => null));
  if (!entry) return json({ error: 'invalid_entry' }, 400);
  const { data, error } = await supabaseAdmin().from('concert_attendance')
    .upsert({ ...entry, user_id: userId }, { onConflict: 'user_id,show_date,artist,venue,city' })
    .select(columns).single();
  return error ? json({ error: 'write_failed' }, 500) : json(data);
}

export async function DELETE(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return json({ error: 'not_registered' }, 401);
  const id = request.nextUrl.searchParams.get('id');
  if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return json({ error: 'invalid_entry' }, 400);
  const { error } = await supabaseAdmin().from('concert_attendance').delete().eq('user_id', userId).eq('id', id);
  return error ? json({ error: 'write_failed' }, 500) : json({ ok: true });
}
