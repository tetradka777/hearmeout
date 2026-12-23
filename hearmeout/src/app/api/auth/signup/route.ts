import { SIGNUP_PRIVACY } from '@/lib/privacy';
import { approved, confirmed, edition } from '@/lib/legalPolicy';
import { recordAcceptance } from '@/lib/acknowledgements';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { setCurrentUserId, hasSessionSecret } from '@/lib/identity';
import { slugifyHandle } from '@/lib/slug';
import { isStrongEnoughPassword } from '@/lib/authValidation';
import { INTERNAL_EMAIL_DOMAIN } from '@/lib/authInternalEmail';
import { clientIp, takeLimit } from '@/lib/rateLimit';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (body?.edition !== edition || !confirmed(body?.choices)) return NextResponse.json({error:'review_required'}, {status:428});
  if (!approved()) return NextResponse.json({error:'registration_paused'}, {status:503});
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!hasSessionSecret()) {
    console.error('signup: SESSION_SECRET is missing or shorter than 32 characters');
    return NextResponse.json({ error: 'server_config' }, { status: 500 });
  }
  if (name.length<2) return NextResponse.json({ error: 'name_required' }, { status: 400 });
  if (name.length > 24) return NextResponse.json({ error: 'name_length' }, { status: 400 });
  // A few new accounts per address per hour: enough for a household, not
  // for a script creating thousands.
  const ipKey = `signup-ip:${clientIp(request)}`;
  if (!takeLimit(ipKey, 5, 60 * 60 * 1000)) return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  if (!isStrongEnoughPassword(password)) return NextResponse.json({ error: 'weak_password' }, { status: 400 });

  const admin = supabaseAdmin();

  const base = slugifyHandle(name);
  let handle = `@${base}`;
  let suffix = 0;
  while (suffix < 50) {
    const { data: existing } = await admin.from('users').select('id').eq('handle', handle).maybeSingle();
    if (!existing) break;
    suffix += 1;
    handle = `@${base}${suffix}`;
  }

  // No real email is collected — Supabase Auth still requires one internally,
  // so we derive a private, never-emailed placeholder from the (unique)
  // handle instead of prompting the user for an address.
  const authEmail = `${handle.slice(1)}@${INTERNAL_EMAIL_DOMAIN}`;

  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
  });
  if (authErr || !authData.user) {

    return NextResponse.json({ error: 'signup_failed' }, { status: 500 });
  }

  const { data: created, error: insertErr } = await admin
    .from('users')
    .insert({ name, handle, auth_user_id: authData.user.id, region: 'US', ...SIGNUP_PRIVACY })
    .select('id, name, handle, avatar_url')
    .single();
  if (insertErr || !created) {
    await admin.auth.admin.deleteUser(authData.user.id);

    return NextResponse.json({ error: 'signup_failed' }, { status: 500 });
  }

  if (!await recordAcceptance(created.id,'signup')) {
    const cleanup=await admin.from('users').delete().eq('id',created.id);
    if(!cleanup.error) await admin.auth.admin.deleteUser(authData.user.id);
    return NextResponse.json({error:'signup_failed'},{status:503});
  }
  // The attempt was reserved before the first async operation.
  await setCurrentUserId(created.id);
  return NextResponse.json({ id: created.id, name: created.name, handle: created.handle, avatarUrl: created.avatar_url });
}
