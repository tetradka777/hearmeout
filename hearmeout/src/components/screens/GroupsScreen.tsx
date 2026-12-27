'use client';
import { CardWait35 } from '../ui/Loading';
import { CompassSearchIcon } from '../ui/Icons';
import { CoverArt } from '../ui/CoverArt';
import { Initial } from '../ui/Initial';

import { useState } from 'react';
import { GroupDialog } from '../GroupDialog';
import { useApp } from '@/lib/AppContext';
import { FanClubGrid } from '../FanClubs';
import type { Device, GroupSummary } from '@/lib/types';
import { FriendPlayerCard } from '../FriendPlayerCard';
import { PROFILE_TAB_EVENT } from '@/lib/uiEvents';
import { useAlbum, useAlbums } from '@/lib/useAlbum';
import { fmt1 } from '@/lib/numberFormat';
import { userAvatarStyle } from '@/lib/format';
import { toLocale, pluralForKey, type Language } from '@/lib/i18n';
import { CoverWall } from '../ui/Visual';
import { useCachedJson } from '@/lib/cachedJson';

// vGroups() "since march": the month, plus the year outside the current one.
// German keeps its capitalised nouns; the rest are lowercased like the
// prototype.
export function sinceLabel(iso: string, language: Language): string {
  const d = new Date(iso);
  const loc = toLocale(language);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  const label = new Intl.DateTimeFormat(loc, thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }).format(d);
  return language === 'de' ? label : label.toLowerCase();
}

function LeadingVote({ albumId }: { albumId: string }) {
  const { t } = useApp();
  const album = useAlbum(albumId);
  return <>{t('groups.voteLeads', { album: album?.title ?? '…' })}</>;
}

// The list shows the people first. The large group cover stays on the detail page.
function GroupCard({ g }: { g: GroupSummary }) {
  const { t, language, viewGroup, me } = useApp();
  const others = g.members.filter(member => member.id !== me?.id);
  const names = others.slice(0, 2).map(member => member.name).join(', ');
  const more = Math.max(0, g.memberCount - 1 - Math.min(2, others.length));
  return (
    <button className="group68" onClick={() => viewGroup(g.id)}>
      <span className="stack68" aria-hidden="true">
        {g.cover && <CoverArt as="span" url={g.cover} fallbackLetter={g.name[0]} className="stackCover68" px={100} />}
        {g.members.slice(0, g.cover ? 2 : 3).map(member => <span className="avt" key={member.id} style={userAvatarStyle(member)}>
          {!member.avatarUrl && <Initial name={member.name} />}
        </span>)}
      </span>
      <span className="groupText68">
        <b title={g.name}>{g.name}</b>
        <span className="names68"><span>{names || t('groups.memberCount', { count: g.memberCount, word: pluralForKey(language, g.memberCount, 'groups.memberOne', 'groups.memberFew', 'groups.memberMany') })}</span>{more > 0 && names && <strong>+{more}</strong>}</span>
        <small>{t('groups.hoursThisWeek', { n: g.hoursWeek ?? 0 })}{g.newPlays > 0 && <> · {t('groups.newPlaysTag', { count: g.newPlays })}</>}</small>
        <small>{g.leadingVote ? <LeadingVote albumId={g.leadingVote} /> : t('groups.voteOpenHint')}</small>
      </span>
      <i className="ic ic-chev" aria-hidden="true" />
    </button>
  );
}

// "Latest in your groups": the newest ratings across all of them, as
// covers — who and the score on each, the group under it.
function LatestInGroups({ groups }: { groups: GroupSummary[] }) {
  const { t, viewGroup, spotifyCovers } = useApp();
  const items = groups.flatMap((g) => (g.recent || []).map((r) => ({ ...r, group: g })))
    .sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6);
  const known = useAlbums(items.map((r) => r.albumId));
  if (!items.length) return null;
  return (
    <div className="sec">
      <h2>{t('groups.latestTitle')}</h2>
      <CoverWall items={items.flatMap((r) => {
        const album = known.find((k) => k.id === r.albumId)?.album;
        if (!album) return [];
        return [{
          key: `${r.group.id}-${r.albumId}-${r.at}`, cover: spotifyCovers[album.id] || album.cover, title: album.title, artist: album.artist, artistId: album.artistId,
          sub: `${r.user.name} · ${r.group.name}`, badge: fmt1(r.stars), onClick: () => viewGroup(r.group.id),
        }];
      })} />
    </div>
  );
}

// Groups list (spec 6.6 "Groups: list"). Tapping a group opens its own
// full-screen page (GroupScreen) via viewGroup, a real navigable route —
// the previous version kept the selected group in local component state,
// so the browser's back button and a shared link to a group didn't work.
export function GroupsScreen(_props: { device: Device }) {
  const { t, friendRequests, me, viewGroup, showScreen, showToast } = useApp();
  // Shared cache (lib/cachedJson): the list shows at once and refreshes.
  const groupsQuery = useCachedJson<GroupSummary[]>('/api/groups');
  const groups = groupsQuery.data ?? (groupsQuery.failed ? [] : null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [firstInvite, setFirstInvite] = useState('');
  const [nameErr, setNameErr] = useState('');
  const [inviteErr, setInviteErr] = useState('');
  const [createErr, setCreateErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadGroups = () => { groupsQuery.reload(); };

  if (!me) return null;

  const openFriends = () => {
    showScreen('profile');
    window.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'friends' }));
  };
  const openModal = () => {
    setNewName(''); setFirstInvite(''); setNameErr(''); setInviteErr(''); setCreateErr('');
    setCreating(true);
  };

  // Spec 6.6 "New group" modal (prototype #gmodal): name 2–30 characters,
  // optional first invite by handle, errors inline under each field.
  const createGroup = async () => {
    if (submitting) return;
    const name = newName.trim();
    const handle = firstInvite.trim().replace(/^@/, '');
    setNameErr(''); setInviteErr(''); setCreateErr('');
    if (name.length < 2 || name.length > 30) { setNameErr(t('groups.nameLengthError')); return; }
    setSubmitting(true);
    const res = await fetch('/api/groups', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, firstInvite: handle || undefined }) }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setSubmitting(false);
    if (res?.ok && body?.id != null) {
      const g = body;
      setCreating(false);
      loadGroups();
      viewGroup(g.id);
      showToast(t('groups.created'));
      return;
    }
    if (body?.error === 'name_length') setNameErr(t('groups.nameLengthError'));
    else if (body?.error === 'invite_not_found') setInviteErr(t('groups.handleNotFound', { handle }));
    else if (body?.error === 'invite_not_friends') setInviteErr(t('groups.handleNotFriend', { handle }));
    else setCreateErr(t('groups.createFailed'));
  };

  return (
    <>
      <div className="social68">
        <h1 className="sr">{t('nav.social')}</h1>
        <section>
          <div className="heading68">
            <h2>{t('profile.friends')}</h2>
            <div className="friendTools68">
              <button onClick={openFriends}>{t('friends.addFriendsTile')}</button>
              <button aria-label={t('discover.searchAria')} onClick={() => showScreen('discover')}><CompassSearchIcon /></button>
            </div>
          </div>
          {friendRequests.incoming.length > 0 && <button className="requests68" onClick={openFriends}>
            {t('friends.incomingRequests')} <b>{friendRequests.incoming.length}</b>
          </button>}
          {me.friends.length ? <div className="hrow people68">
            {me.friends.map(friend => <FriendPlayerCard key={friend.id} user={friend} />)}
          </div> : <p className="muted">{t('match.addFriendHint')}</p>}
          <button className="match68" onClick={() => showScreen('match')}>
            <i className="ic ic-repeat" aria-hidden="true" />
            <b>{t('social.musicMatch')}</b>
            <i className="ic ic-chev" aria-hidden="true" />
          </button>
        </section>
        <section>
          <div className="heading68">
            <h2>{t('groups.title')}</h2>
            <button onClick={openModal} aria-haspopup="dialog"><span aria-hidden="true">+</span> {t('groups.createGroup')}</button>
          </div>
          {groupsQuery.failed && !groupsQuery.data ? <div role="status">{t('generic.loadError')} <button className="btn ghost" onClick={loadGroups}>{t('crash.retry')}</button></div>
            : groups === null ? <CardWait35 kind="groups" />
            : groups.length ? <div className="list68">{groups.map(g => <GroupCard key={g.id} g={g} />)}</div>
            : <p className="muted">{t('groups.newGroupHint')}</p>}
        </section>
        <FanClubGrid />
        {groups && <LatestInGroups groups={groups} />}
      </div>

      {creating && <GroupDialog titleId="gmt" close={() => setCreating(false)}>{dismiss => (
          <form className="tile create68"
            onSubmit={(e) => { e.preventDefault(); createGroup(); }}
          >
            <h2 id="gmt" style={{ marginBottom: 6 }}>{t('groups.newGroup')}</h2>
            <p className="muted" style={{ fontWeight: 600, marginBottom: 14 }}>{t('groups.modalBody')}</p>
            <label htmlFor="gname">{t('groups.nameLabel')}</label>
            <input
              className="field"
              id="gname"
              maxLength={30}
              placeholder={t('groups.nameExample')}
              value={newName}
              autoFocus
              aria-invalid={!!nameErr}
              aria-describedby="gnerr"
              onChange={(e) => setNewName(e.target.value)}
            />
            <p className="ferr" id="gnerr" role="alert">{nameErr}</p>
            <label htmlFor="gfirst" style={{ marginTop: 10 }}>{t('groups.firstInviteLabel')}</label>
            <input
              className="field"
              id="gfirst"
              placeholder={t('friends.handlePlaceholder')}
              value={firstInvite}
              aria-invalid={!!inviteErr}
              aria-describedby="gferr"
              onChange={(e) => setFirstInvite(e.target.value)}
            />
            <p className="ferr" id="gferr" role="alert">{inviteErr}</p>
            {createErr && <p className="ferr" role="alert">{createErr}</p>}
            <div className="acts">
              <button aria-busy={submitting} type="submit" className="btn lg" disabled={submitting}>{t('groups.createGroup')}</button>
              <button type="button" className="btn ghost lg" onClick={dismiss}>{t('groups.cancel')}</button>
            </div>
          </form>
      )}</GroupDialog>}
    </>
  );
}
