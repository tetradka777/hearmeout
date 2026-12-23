import { spotifyTesterAllowed } from '@/lib/spotifyTester';
import { randomBytes } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { spotifyAuthUrl } from '@/lib/spotify';
import { currentSession, getCurrentUserId } from '@/lib/identity';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.redirect(`${origin}/`);
  if (!spotifyTesterAllowed(userId)) return NextResponse.redirect(`${origin}/?spotify_error=testers_only`);

  const state = randomBytes(16).toString('hex');
  const cookieStore = await cookies();
  cookieStore.set('spotify_oauth_state', userId + '.' + state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 600,
    path: '/',
  });
  return NextResponse.redirect(spotifyAuthUrl(state));
}

// A transaction removes tokens and opens a data-removal ticket.
export async function DELETE() {
  const userId = (await currentSession())?.id;
  if (!userId) return NextResponse.json({ error: 'not_registered' }, { status: 401 });
  const { error } = await supabaseAdmin().rpc('hmo_disconnect', {uid:userId});
  if (error) return NextResponse.json({ error: 'request_failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
