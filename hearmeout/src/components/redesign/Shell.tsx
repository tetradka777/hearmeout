'use client';
import { Initial } from '../ui/Initial';

import { useLayoutEffect, useState, useCallback, useRef, type MouseEvent, type ReactNode } from 'react';
import { useApp } from '@/lib/AppContext';
import { userAvatarStyle } from '@/lib/format';
import type { ScreenName } from '@/lib/types';
import type { TranslationKey } from '@/lib/i18n';
import { ConcertRequest, CreateSheet } from './CreateSheet';
import { HomeIcon, CompassSearchIcon } from '../ui/Icons';
import { GroupsIcon } from './icons';
import { ProfileSlots } from './ProfileMast';
import { AlbumShareSlot } from './AlbumShareSlot';
import { TopButtons } from './TopButtons';
import { GlobalPlayer } from '../DockedPlayer';
import { trackKey, usePlayer } from '@/lib/PlayerContext';
import { useTrackOnScreen } from '@/lib/useTrackOnScreen';
import { Toast } from '../ui/Toast';
import { tapFeedback } from '@/lib/tapFeedback';
import { warmScreen } from '../screenModules';

const destinations: { screen: ScreenName; label: TranslationKey; icon?: ReactNode; details: ScreenName[] }[] = [
  { screen: 'catalog', label: 'nav.home', icon: <HomeIcon />, details: ['concerts', 'notifications'] },
  { screen: 'groups', label: 'nav.social', icon: <GroupsIcon />, details: ['match', 'friend', 'group', 'fanclub', 'swap'] },
  { screen: 'discover', label: 'discover.searchAria', icon: <CompassSearchIcon />, details: ['artist'] },
  { screen: 'profile', label: 'nav.profile', details: ['settings', 'editProfile', 'profileSettings', 'diary', 'later', 'stats'] },
];
const titles: Partial<Record<ScreenName, TranslationKey>> = {
  notifications: 'notify.title', settings: 'settings.title', editProfile: 'profile.editBtn', profileSettings: 'sound.profileSettings',
  history: 'history.title', diary: 'diary.title', swap: 'swap.title', later: 'nav.later',
  concerts: 'concerts.title', stats: 'nav.stats', match: 'nav.match',
};

function isEditing(element: Element | null) {
  return element instanceof HTMLElement && (element.isContentEditable
    || element.matches('textarea, input:not([readonly]):is(:not([type]),[type=text],[type=search],[type=email],[type=url],[type=tel],[type=password],[type=number])'));
}

function focusNavButton(event: MouseEvent<HTMLElement>) {
  const button = (event.target as Element).closest('button');
  if (!button || event.button !== 0) return;
  event.preventDefault();
  button.focus({ preventScroll: true });
}

export function RedesignShell({ children }: { children: ReactNode }) {
  const { me, t, state, showScreen, goBack, openAlbum, openAlbumRating, friendRequests } = useApp();
  const screen = state.activeScreen;
  const profile = screen === 'profile' || screen === 'friend';
  const [mobileSlot, setMobileSlot] = useState<HTMLDivElement | null>(null);
  const [albumShareSlot, setAlbumShareSlot] = useState<HTMLDivElement | null>(null);
  const [wideSlot, setWideSlot] = useState<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [creating, setCreating] = useState<ScreenName | null>(null);
  const [concert, setConcert] = useState(false);
  const consumed = useCallback(() => setConcert(false), []);
  const club = screen === 'artist' && state.viewingFanClub && state.viewingFanClub.id === state.currentArtist?.id;
  const destination = destinations.find(item => club ? item.screen === 'groups' : item.screen === screen || item.details.includes(screen));
  const root = destination?.screen === screen;
  const title = titles[screen];
  if (creating && creating !== screen) setCreating(null);
  const canCreate = screen === 'catalog' || screen === 'profile';
  const add = canCreate && <button className="add65" aria-label={t('nav.create')} aria-haspopup="dialog" onClick={() => setCreating(screen)}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path stroke="currentColor" strokeLinecap="round" strokeWidth="2.6" d="M4 12h16M12 4v16" /></svg>
  </button>;
  const immersive = screen === 'recap' || screen === 'albumRating' || state.justRegistered;
  const fallback: Partial<Record<ScreenName, ScreenName>> = {
    diary: state.diaryUserId && state.diaryUserId !== me?.id ? 'friend' : 'profile',
    swap: 'match', artist: club ? 'groups' : 'catalog', concerts: 'catalog',
    history: state.historyOrigin === 'rate' ? 'rate' : state.historyOrigin === 'profile' ? 'profile' : 'catalog',
  };
  const brand = root
    ? <button className="logo" onClick={() => showScreen('catalog')}><span className="mk" />hearmeout</button>
    : <button className="back47" aria-label={t('artist.back')} onClick={() => goBack(fallback[screen] ?? destination?.screen ?? 'catalog')}><i className="arr47" /></button>;
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!shell || !meta) return;
    const html = document.documentElement;
    const sync = () => {
      const color = getComputedStyle(shell).getPropertyValue('--shell-top').trim();
      if (!color) return;
      meta.content = color;
      html.style.setProperty('--shell-effective', color);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(html, { attributeFilter: ['data-mode', 'data-design'] });
    observer.observe(shell, { attributeFilter: ['style', 'data-view'] });
    return () => {
      observer.disconnect();
      html.style.removeProperty('--shell-effective');
      meta.content = getComputedStyle(html).getPropertyValue('--bg').trim();
    };
  }, []);
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncKeyboard = () => {
      const keyboard = viewport.scale < 1.05 && isEditing(document.activeElement)
        && document.documentElement.clientHeight - viewport.height > 100;
      shell.toggleAttribute('data-keyboard', keyboard);
    };
    syncKeyboard();
    viewport.addEventListener('resize', syncKeyboard);
    document.addEventListener('focusin', syncKeyboard);
    // At focusout activeElement can still be the outgoing field.
    const afterBlur = () => queueMicrotask(syncKeyboard);
    document.addEventListener('focusout', afterBlur);
    return () => {
      viewport.removeEventListener('resize', syncKeyboard);
      document.removeEventListener('focusin', syncKeyboard);
      document.removeEventListener('focusout', afterBlur);
    };
  }, []);
  const inbox = screen === 'notifications';
  const navigation = (mobile: boolean) => destinations.map(({ screen: target, label, icon }) => {
    const active = destination?.screen === target;
    const avatar = mobile && target === 'profile' && me;
    const warm = () => warmScreen(target);
    return <button key={target} onPointerEnter={warm} onPointerDown={warm} onFocus={warm}
      aria-label={t(label)} aria-current={active ? 'page' : undefined}
      className={[avatar && 'tbp', active && 'on'].filter(Boolean).join(' ')}
      onClick={(event) => { if (mobile && screen !== target && event.detail > 0) tapFeedback(); if (screen !== target) showScreen(target); }}>
      {avatar ? <>
        <span className="avt" style={{ ...userAvatarStyle(avatar), backgroundSize: 'cover' }}>{!avatar.avatarUrl && <Initial name={avatar.name} />}</span>
        {friendRequests.incoming.length > 0 && <span className="badge" aria-hidden="true">{friendRequests.incoming.length}</span>}
      </> : mobile && icon ? icon : t(label)}
    </button>;
  });
  const { currentTrack, quiet } = usePlayer();
  const hasPlayer = !!currentTrack && !quiet;
  // The bar folds away while the playing track's own play button is in view.
  const trackInView = useTrackOnScreen(hasPlayer && currentTrack ? trackKey(currentTrack) : null);
  const barShown = hasPlayer && !trackInView;

  return (
    <div ref={shellRef} data-view={screen} data-root-nav={root && !immersive ? '' : undefined} className={`rd${hasPlayer ? ' hasmp' : ''}`}>
      {/* Keyboard users skip the menus straight to the screen (shown on focus).
          A button, not an #main link: a hash change would add a history
          entry, and back/forward drive the screen here. */}
      <button className="skip" onClick={() => document.getElementById('main')?.focus()}>{t('nav.skipToContent')}</button>
      <div className="wrap">
      {!immersive && <>
      <div className="nav">
        <div className="identity91">
          {brand}
          {profile && <div className="slot70" ref={setWideSlot} />}
        </div>
        {!inbox && <nav aria-label={t('nav.main')} onMouseDown={focusNavButton}>
          {navigation(false)}
        </nav>}
        <div className="topr">
          {!inbox && screen !== 'editProfile' && <button className="rate65" onClick={() => screen === "rate" ? openAlbumRating(state.currentAlbumId) : openAlbum(state.currentAlbumId)}>{t('nav.rate')}</button>}
          {add}
          <TopButtons />
        </div>
      </div>

      {screen !== 'groups' && screen !== 'discover' && <header className="mobtop">
        {add}
        {screen !== 'profile' && brand}
        {profile && <div className="slot70" ref={setMobileSlot} />}
        {title && <span className="title65">{t(title)}</span>}
        <div className="topr" ref={screen === 'rate' ? setAlbumShareSlot : undefined}>{screen !== 'rate' && <TopButtons />}</div>
      </header>}
      {creating && canCreate && <CreateSheet close={() => setCreating(null)} concert={() => { setConcert(true); showScreen('catalog'); }} />}
      </>}

      <main id="main" tabIndex={-1}>
        <ConcertRequest.Provider value={concert && screen === 'catalog' ? consumed : null}>
          <ProfileSlots.Provider value={[mobileSlot, wideSlot].filter((slot): slot is HTMLDivElement => !!slot)}><AlbumShareSlot.Provider value={albumShareSlot}>{children}</AlbumShareSlot.Provider></ProfileSlots.Provider>
        </ConcertRequest.Provider>
      </main>
      </div>

      {/* Phone: the bottom menu, with the preview bar sliding out of its top
          (one glass block, a thin line between). The mini-player takes
          priority over the now-playing bar while active (spec 13.17.2). */}
      {!immersive && !inbox && <div className={`dock24${barShown ? ' on' : ''}`}>
      <GlobalPlayer shown={barShown} />
      {root && <nav className="tabbar" aria-label={t('nav.main')}>
        {navigation(true)}
      </nav>}
      </div>}

      <Toast />
    </div>
  );
}
