import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getCurrentUserId } from '@/lib/identity';
import {
  DIARY_PAGE_SIZE, DIARY_UUID, diaryEntry,
  diaryEntriesQuery, diaryOwnedQuery,
} from '@/lib/musicDiary';

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: NextRequest) {
  const viewerId = await getCurrentUserId();
  if (!viewerId) return json({ error: 'not_registered' }, 401);
  const params = request.nextUrl.searchParams;
  const ownerId = params.get('userId') ?? viewerId;
  if (ownerId !== viewerId) return json({ error: 'feature_retired' }, 410);
  const rawFrom = params.get('from') ?? '0';
  const from = Number(rawFrom);
  if (!DIARY_UUID.test(ownerId) || !/^\d+$/.test(rawFrom) || !Number.isSafeInteger(from) || from > 2147483627) return json({ error: 'invalid_payload' }, 400);
  const summary = params.get('summary') === '1';
  const admin = supabaseAdmin();
  try {
    const { data, error, count } = await diaryEntriesQuery(admin, ownerId, viewerId, summary)
      .range(summary ? 0 : from, summary ? 0 : from + DIARY_PAGE_SIZE - 1);
    if (error) return json({ error: 'diary_read_failed' }, 500);
    const rows = (data ?? []) as unknown as Record<string, unknown>[];
    if (summary) return json({ total: count ?? 0, lastDate: rows[0]?.listened_on ?? null });
    const entries = rows.map(diaryEntry);
    const total = count ?? 0;
    return json({ entries, total, next: from + entries.length < total ? from + entries.length : null });
  } catch {
    return json({ error: 'diary_read_failed' }, 500);
  }
}

export async function POST() { return json({ error: 'feature_retired' }, 410); }
export async function PATCH() { return json({ error: 'feature_retired' }, 410); }

// Existing entries stay available to their owner for access or removal.
export async function DELETE(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return json({ error: 'not_registered' }, 401);
  const id = request.nextUrl.searchParams.get('id') ?? '';
  if (!DIARY_UUID.test(id)) return json({ error: 'invalid_payload' }, 400);
  try {
    const { data, error } = await diaryOwnedQuery(supabaseAdmin(), 'delete', userId, id).select('id').maybeSingle();
    if (error) return json({ error: 'diary_write_failed' }, 500);
    if (!data) return json({ error: 'not_found' }, 404);
    return json({ ok: true });
  } catch {
    return json({ error: 'diary_write_failed' }, 500);
  }
}
