import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { supabaseAdmin } from './supabaseAdmin';
import { approved, required, revision } from './legalPolicy';
import { closedBetaEnabled, betaAccountAccepted, betaMemberPresent } from './betaPolicy';

export const IDENTITY_COOKIE = 'hmo_uid';
export const hasSessionSecret = () => (process.env.SESSION_SECRET?.length ?? 0) >= 32;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

// Opaque bearer. Only a hash is stored. Session version and decisions are
// checked against the database, never taken from the browser or a process cache.
export async function sessionFor(token?: string) {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const {data,error} = await supabaseAdmin().from('hmo_sessions')
    .select('user_id,version,issued_at,expires_at,users!inner(session_version,auth_user_id,hmo_ack(purpose,revision,edition,decision),hmo_beta_members(user_id))')
    .eq('token_hash',digest(token)).maybeSingle();
  if (error) throw new Error('Session store unavailable');
  if (!data) return null;
  const account = data.users as unknown as {session_version:number;auth_user_id:string|null;hmo_beta_members:unknown;hmo_ack:{purpose:string;revision:string;edition:string;decision:string}[]};
  const now=Date.now(), age=now-Date.parse(data.issued_at);
  if (!account || data.version !== account.session_version || !(Date.parse(data.expires_at)>now)) return null;
  return {id:data.user_id as string, recent:age>=0 && age<600000,
    accepted:closedBetaEnabled ? betaAccountAccepted(account.auth_user_id,account.hmo_ack,betaMemberPresent(account.hmo_beta_members,data.user_id)) : approved() && required.every(k=>account.hmo_ack.some(a=>a.purpose===k && a.revision===revision))};
}

export async function currentSession() {
  return sessionFor((await cookies()).get(IDENTITY_COOKIE)?.value);
}
export async function getCurrentUserId(): Promise<string|null> {
  const session=await currentSession();
  return session?.accepted ? session.id : null;
}

export async function revokeSession() {
  const jar=await cookies();
  const token=jar.get(IDENTITY_COOKIE)?.value;
  if (token) {
    const {error}=await supabaseAdmin().from('hmo_sessions').delete().eq('token_hash',digest(token));
    if (error) throw new Error('Revocation unavailable');
  }
  jar.delete(IDENTITY_COOKIE);
  jar.delete('spotify_oauth_state');
}

export async function setCurrentUserId(userId: string) {
  const db=supabaseAdmin();
  const {data,error}=await db.from('users').select('session_version').eq('id',userId).single();
  if(error || !Number.isInteger(data?.session_version)) throw new Error('Session store unavailable');
  const jar=await cookies();
  const previous = jar.get(IDENTITY_COOKIE)?.value;
  if (previous) {
    const { error: revokeError } = await db.from('hmo_sessions').delete().eq('token_hash',digest(previous));
    if (revokeError) throw new Error('Session rotation unavailable');
  }
  const token=randomBytes(32).toString('base64url');
  const result=await db.from('hmo_sessions').insert({token_hash:digest(token),user_id:userId,version:data!.session_version});
  if(result.error) throw new Error('Session creation failed');
  jar.delete('spotify_oauth_state');
  jar.set(IDENTITY_COOKIE, token, {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:2592000});
}
