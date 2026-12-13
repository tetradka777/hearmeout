'use client';

import { useApp } from '@/lib/AppContext';
import { CompassSearchIcon } from '../ui/Icons';
import { warmScreen } from '../screenModules';
import { BellIcon, GearIcon } from './icons';

export function TopButtons() {
  const { t, me, showScreen, notifications, state } = useApp();
  if (!me) return null;
  if (state.activeScreen === 'profile') return <button className="ib" onClick={() => showScreen('settings')} aria-label={t('settings.menuSettings')}><GearIcon /></button>;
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
      <button className="ib" onPointerEnter={() => warmScreen('discover')} onFocus={() => warmScreen('discover')} onClick={() => showScreen('discover')} aria-label={t('discover.searchAria')}>
        <CompassSearchIcon />
      </button>
    </>
  );
}
