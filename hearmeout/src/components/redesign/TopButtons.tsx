'use client';

import { useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { CompassSearchIcon } from '../ui/Icons';
import { warmScreen } from '../screenModules';
import { NotificationsModal } from './NotificationsModal';
import { BellIcon, GearIcon } from './icons';

export function TopButtons() {
  const { t, me, showScreen, notifications, state } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);
  if (!me) return null;
  if (state.activeScreen === 'profile') return <button className="ib" onClick={() => showScreen('settings')} aria-label={t('settings.menuSettings')}><GearIcon /></button>;
  if (state.activeScreen === 'settings' || state.activeScreen === 'profileSettings' || state.activeScreen === 'discover') return null;
  const unread = notifications.unread;
  return (
    <>
      <span className="tb15">
        <button className="ib" onClick={() => setShowNotifications(true)} aria-label={[t('notify.title'), unread ? t('notify.unreadAria', { count: unread }) : ''].filter(Boolean).join(' · ')}>
          <BellIcon />
        </button>
        {unread > 0 && <span className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </span>
      <button className="ib" onPointerEnter={() => warmScreen('discover')} onFocus={() => warmScreen('discover')} onClick={() => showScreen('discover')} aria-label={t('discover.searchAria')}>
        <CompassSearchIcon />
      </button>
      {showNotifications && <NotificationsModal onClose={() => setShowNotifications(false)} />}
    </>
  );
}
