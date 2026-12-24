'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useStartupReady } from '@/lib/startupReadiness';
import { Initial } from './ui/Initial';

import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import { useImageMaterial } from '@/lib/imageColor';
import { useNearViewport } from '@/lib/useNearViewport';
import { computeMatch } from '@/lib/matchScore';
import { formatRelative } from '@/lib/format';
import { invitePath } from '@/lib/pendingInvite';
import { PROFILE_TAB_EVENT } from '@/lib/uiEvents';
import type { ApiUser, PublicProfile } from '@/lib/types';

// A friend's photo with their real taste match and latest music timestamp.
// Missing photos use the neutral initial.
export function FriendPlayerCard({ user, demo = false }: { user: ApiUser; demo?: boolean }) {
  const { t, language, me, viewFriend } = useApp();
  const [ref, near] = useNearViewport<HTMLButtonElement>();
  const ready = useStartupReady();
  const [profileNear, setProfileNear] = useState(false);
  useEffect(() => {
    if (!ready || profileNear || !ref.current) return;
    if (typeof IntersectionObserver === 'undefined') { const frame = requestAnimationFrame(() => setProfileNear(true)); return () => cancelAnimationFrame(frame); }
    // Images can warm well ahead of a horizontal shelf; expensive account
    // profile data is useful only when its card is about to be seen.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setProfileNear(true);
    }, { rootMargin: '120px 0px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ready, profileNear, ref]);
  const { data: profile, failed } = useCachedJson<PublicProfile>(profileNear ? `/api/users/${user.id}` : null);
  // Hooks before the early return: a hook after it crashed the page (React
  // #300) when a demo profile turned out missing.
  const { style, pending } = useImageMaterial(user.avatarUrl, near, 'photo');
  if (demo && failed) return null; // a demo profile missing from this database
  const pct = profile && me ? computeMatch(me.genres, profile.genres) : null;
  const play = profile?.nowPlaying || profile?.lastPlayed || null;
  return (
    <button ref={ref} title={user.name || user.handle} className="tile fc20 friend25 t-material58" style={style} data-material-pending={pending || undefined} onClick={() => viewFriend(user.id)}>
      <span className="initial25"><Initial name={user.name} /></span>
      {near && user.avatarUrl && <Image unoptimized loading="eager" width={128} height={128} key={user.avatarUrl} className="photo25" src={user.avatarUrl} alt="" decoding="async" draggable={false}
        onLoad={event => { event.currentTarget.dataset.ready = ''; }}
        onError={event => { event.currentTarget.hidden = true; }} />}
      <span className="friend25text">
        <b className="nm">{user.name}</b>
        <span className="friend25meta">{pct != null && <span className="mt">{pct}% {t('home.matchWord')}</span>}{play && <time dateTime={play.startedAt}>{formatRelative(play.startedAt, language)}</time>}</span>
      </span>
    </button>
  );
}

// The dashed "add friends" card: sends your invite link — the phone's share
// sheet, else the clipboard, else the profile's friends tab.
export function AddFriendCard() {
  const { t, me, showScreen, showToast } = useApp();
  if (!me) return null;
  const openFriendsTab = () => { showScreen('profile'); window.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'friends' })); };
  const shareInvite = async () => {
    const url = `${window.location.origin}${invitePath(me)}`;
    const text = t('friends.inviteLinkMessage', { name: me.name.split(' ')[0] });
    if (navigator.share) {
      try { await navigator.share({ url, text }); return; } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(`${text} ${url}`); showToast(t('toast.inviteCopied')); } catch { openFriendsTab(); }
  };
  return (
    <button className="tile fc20 add" onClick={shareInvite}>
      <span className="fcp"><span className="avt">+</span></span>
      <b className="nm">{t('friends.addFriendsTile')}</b>
      <span className="mt">{t('friends.sendInviteLink')}</span>
    </button>
  );
}
