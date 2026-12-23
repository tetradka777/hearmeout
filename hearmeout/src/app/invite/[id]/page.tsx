import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { cache } from 'react';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadLanguage, pickLanguage, translate, type Language } from '@/lib/i18n';
import { shareMetadata } from '@/lib/siteMeta';
import { inviteLookupColumn } from '@/lib/shareRouteParams';
import { notFound } from 'next/navigation';
import InviteClient, { type InviterInfo } from './InviteClient';

// Server half of /invite/[id]: resolves the inviter and the visitor's
// language for the <title>, the link preview and the first paint; the
// client half (InviteClient) handles the session and the add button.
const loadInviter = cache(async (id: string): Promise<InviterInfo | null> => {
  // Old links carry the account id; new ones the invite code (migration 024).
  const column = inviteLookupColumn(id);
  if (!column) return null;
  const { data, error } = await supabaseAdmin().from('users').select('id, name, handle, avatar_url').eq(column, id).maybeSingle();
  if (error) throw new Error('Invitation lookup failed');
  return data ? { id: data.id, name: data.name, handle: data.handle, avatarUrl: data.avatar_url } : null;
});

// No Accept-Language at all is a link-preview bot (Telegram, VK): English,
// like the site's own preview (lib/siteMeta.ts).
async function requestLanguage(): Promise<Language> {
  const header = (await headers()).get('accept-language');
  const lang = header ? pickLanguage(header) : 'en';
  await loadLanguage(lang);
  return lang;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const [inviter, lang] = await Promise.all([loadInviter(id), requestLanguage()]);
  if (!inviter) notFound();
  const title = translate(lang, 'invite.title', { name: inviter.name });
  const description = translate(lang, 'invite.body', { name: inviter.name.split(' ')[0] });
  return shareMetadata(title, description, `/invite/${encodeURIComponent(id)}`);
}

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [inviter, lang] = await Promise.all([loadInviter(id), requestLanguage()]);
  if (!inviter) notFound();
  const host = (await headers()).get('host') ?? 'hearmeoutt.art';
  return <InviteClient id={id} initialInviter={inviter} initialLanguage={lang} host={host} />;
}
