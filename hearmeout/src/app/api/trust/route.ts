import { currentSession } from '@/lib/identity';
import { forgetFriendIds } from '@/lib/friendIds';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { AssistedExportRequired, exportTrustData, parseTrustAction } from '@/lib/trustData';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const failure = (status = 503, error = 'trust_unavailable') => Response.json({ error }, { status, headers });

export async function GET() {
  const session = await currentSession();
  const owner = session?.id;
  if (!owner) return failure(401, 'not_registered');
  const db = supabaseAdmin();
  const [blocks, tickets] = await Promise.all([
    db.from('user_blocks').select('person:users!blocked_id(id,name,handle)').eq('user_id', owner).order('created_at', { ascending: false }),
    db.from('trust_tickets').select('id,kind,status,created_at').eq('user_id', owner).order('created_at', { ascending: false }).limit(50),
  ]);
  if (blocks.error || tickets.error) return failure();
  return Response.json({ blocked: blocks.data.map(row => row.person).filter(Boolean), tickets: tickets.data }, { headers });
}

export async function POST(request: Request) {
  const session = await currentSession();
  const owner = session?.id;
  if (!owner) return failure(401, 'not_registered');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return failure(415, 'json_required');
  }
  const action = parseTrustAction(await request.json().catch(() => null), owner);
  if (!action) return failure(400, 'invalid_payload');
  const db = supabaseAdmin();
  if (!session.accepted && !['request','export'].includes(action.action)) return failure(428,'review_required');
  if (action.action === 'export') {
    if (!session.recent) return failure(403,'sign_in_again');
    try {
      return Response.json(await exportTrustData(db, owner), {
        headers: { ...headers, 'Content-Disposition': 'attachment; filename="hearmeout-data.json"' },
      });
    } catch (error) {
      return error instanceof AssistedExportRequired ? failure(413, 'request_assisted_export') : failure();
    }
  }
  if (action.action === 'report' || action.action === 'request') {
    const { data, error } = await db.from('trust_tickets').insert({
      user_id: owner, kind: action.kind, details: action.details, subject_id: action.userId,
    }).select('id').single();
    if (error || !data) return failure();
    return Response.json({ ok: true, id: data.id }, { status: 201, headers });
  }
  const { error } = action.action === 'block'
    ? await db.from('user_blocks').upsert({ user_id: owner, blocked_id: action.userId }, { ignoreDuplicates: true })
    : await db.from('user_blocks').delete().eq('user_id', owner).eq('blocked_id', action.userId!);
  if (error) return failure();
  forgetFriendIds(owner, action.userId!);
  return Response.json({ ok: true }, { headers });
}
