'use client';

import { useApp } from '@/lib/AppContext';
import { CompassSearchIcon, ShareIcon } from '../ui/Icons';
import { warmScreen } from '../screenModules';
import { BellIcon, GearIcon } from './icons';

export function TopButtons() {
  const { t, me, showScreen, notifications, state } = useApp();
  if (!me) return null;
  if (state.activeScreen === 'editProfile') return <button className="save71" form="edit71" type="submit">{t('top4.save')}</button>;
  if (state.activeScreen === 'friend') return null;
  if (state.activeScreen === 'group') {
    const jump = (id: string) => {
      const field = document.getElementById(id);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center' });
    };
    return <div className="tools65">
      <button className="ib" onClick={() => jump('ginv')} aria-label={t('groups.inviteByHandle')}><i className="ic ic-users" aria-hidden="true" /></button>
      <button className="ib" onClick={() => jump('groupSettings68')} aria-label={t('settings.menuSettings')}><GearIcon /></button>
    </div>;
  }
  if (state.activeScreen === 'profile') return <div className="tools65">
    <ProfileShare handle={me.handle} />
    <button className="ib" onClick={() => showScreen('settings')} aria-label={t('settings.menuSettings')}><GearIcon /></button>
  </div>;
  if (state.activeScreen === 'settings' || state.activeScreen === 'profileSettings' || state.activeScreen === 'discover' || state.activeScreen === 'notifications') return null;
  const unread = notifications.unread;
  return (
    <>
      <span className="tb15">
        <button className="ib" onClick={() => showScreen('notifications')} aria-label={[t('notify.title'), unread ? t('notify.unreadAria', { count: unread }) : ''].filter(Boolean).join(' · ')}>
          <BellIcon />
        </button>
        {unread > 0 && <span className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </span>
      {state.activeScreen !== 'catalog' && state.activeScreen !== 'groups' && <button className="ib" onPointerEnter={() => warmScreen('discover')} onFocus={() => warmScreen('discover')} onClick={() => showScreen('discover')} aria-label={t('discover.searchAria')}>
        <CompassSearchIcon />
      </button>}
    </>
  );
}

export function ProfileShare({ handle }: { handle: string }) {
  const { t, showToast } = useApp();
  const shareProfile = async () => {
    const url = new URL('/u/' + encodeURIComponent(handle.replace(/^@/, '')), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      showToast(t('profile.shareLinkCopied'));
    } catch {
      showToast(url);
    }
  };
  return <button className="ib" onClick={shareProfile} aria-label={t('profile.shareProfile')}><ShareIcon /></button>;
}
