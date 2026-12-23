import { isDemoAccountId } from './demoAccounts';
import { normalizeLanguage, type Language } from './i18n';
import type { ApiUser, FriendRequest } from './types';

export type InviterInfo = Pick<ApiUser, 'id' | 'name' | 'handle' | 'avatarUrl'>;
export type InviteRelation = 'self' | 'demo' | 'friend' | 'out' | 'in' | 'none';
type InviteViewer = { state: 'anonymous' } | { state: 'missing' } | {state: 'authenticated'; relation: InviteRelation; language: Language; profile: InviterInfo};
type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

// A server-resolved invite already contains the anonymous profile. Check the
// session first; don't mistake transport/server failures for being signed out.
export async function loadInviteViewer(fetcher: Fetcher, userId: string, signal?: AbortSignal): Promise<InviteViewer> {
  const meResponse = await fetcher('/api/me', {signal});
  if (meResponse.status === 401) return {state: 'anonymous'};
  if (!meResponse.ok) throw new Error('Session temporarily unavailable');
  const me = await meResponse.json() as {id: string; language?: string; friends?: ApiUser[]};
  if (!me?.id) throw new Error('Invalid session response');
  const [profileResponse, requestResponse] = await Promise.all([
    fetcher(`/api/users/${encodeURIComponent(userId)}`, {signal}),
    fetcher('/api/friends/requests', {signal}),
  ]);
  if (profileResponse.status === 404) return {state: 'missing'};
  if (requestResponse.status === 401) return {state: 'anonymous'};
  if (!profileResponse.ok || !requestResponse.ok) throw new Error('Invitation temporarily unavailable');
  const [profile, requests] = await Promise.all([profileResponse.json(), requestResponse.json()]) as [InviterInfo, {incoming?: FriendRequest[]; outgoing?: FriendRequest[]}];
  if (!profile?.id || !requests) throw new Error('Invalid invitation response');
  const hasId = (list: FriendRequest[] | undefined) => (list ?? []).some(r => r.user?.id === userId);
  const relation: InviteRelation = me.id === userId ? 'self' : isDemoAccountId(userId) ? 'demo' : (me.friends ?? []).some(f => f.id === userId) ? 'friend' : hasId(requests.outgoing) ? 'out' : hasId(requests.incoming) ? 'in' : 'none';
  return {state: 'authenticated', relation, language: normalizeLanguage(me.language), profile};
}

// Failed fetches must unlock the action; do not claim a request succeeded
// unless the API confirms it. The server handles duplicate requests.
export async function sendInviteRequest(fetcher: Fetcher, userId: string, signal?: AbortSignal): Promise<'friend' | 'out' | 'error'> {
  try {
    const response = await fetcher('/api/friends', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({userId}), signal });
    const data = await response.json().catch(() => null);
    if (!response.ok) return data?.error === 'already_friends' ? 'friend' : 'error';
    if (data?.status === 'accepted') return 'friend';
    if (data?.status === 'pending') return 'out';
    return 'error';
  } catch { return 'error'; }
}