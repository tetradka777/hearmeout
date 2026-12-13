'use client';
import { Initial } from '../ui/Initial';

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { useApp } from '@/lib/AppContext';
import { userAvatarStyle } from '@/lib/format';
import type { ScreenName } from '@/lib/types';
import type { TranslationKey } from '@/lib/i18n';
import { HomeIcon, PeopleIcon } from '../ui/Icons';
import { GroupsIcon } from './icons';
import { TopButtons } from './TopButtons';
import { GlobalPlayer } from '../DockedPlayer';
import { trackKey, usePlayer } from '@/lib/PlayerContext';
import { useTrackOnScreen } from '@/lib/useTrackOnScreen';
import { Toast } from '../ui/Toast';
import { tapFeedback } from '@/lib/tapFeedback';
import { warmScreen } from '../screenModules';

type NavItem = { screen: ScreenName; labelKey: TranslationKey };

function useNavItems(): NavItem[] {
  return [
    { screen: 'catalog', labelKey: 'nav.home' },
    { screen: 'rate', labelKey: 'nav.rate' },
    { screen: 'match', labelKey: 'nav.match' },
    { screen: 'groups', labelKey: 'nav.groups' },
    // The tab bar has your photo for this; the top bar needs it written.
    { screen: 'profile', labelKey: 'nav.profile' },
  ];
}

const NAV_GROUP: Record<ScreenName, ScreenName | null> = {
  catalog: 'catalog', artist: null,
  history: null, rate: 'rate',
  match: 'match', friend: 'match',
  stats: null, recap: null,
  groups: 'groups',
  group: 'groups',
  fanclub: 'groups',
  concerts: 'catalog',
  discover: null,
  notifications: null,
  profile: 'profile',
  settings: null, profileSettings: null,
  states: null,
  later: null,
  diary: 'profile',
  swap: 'match',
};

// Statistics isn't in the menu: it opens from the profile.
const TAB_SCREENS: ScreenName[] = ['catalog', 'match', 'groups'];
const TAB_LABEL: Partial<Record<ScreenName, TranslationKey>> = {
  catalog: 'nav.home', match: 'nav.match', groups: 'nav.groups',
};
const TAB_ICON: Partial<Record<ScreenName, ReactNode>> = {
  catalog: <HomeIcon />, match: <PeopleIcon />, groups: <GroupsIcon />,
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
  const { me, t, state, showScreen, goBack, openAlbum, friendRequests } = useApp();
  // "Rate" opens the album/rate screen for the album last looked at
  // (prototype: go('rate') with S.album), not the ratings history.
  const goToNavItem = (screen: ScreenName) => (screen === 'rate' ? openAlbum(state.currentAlbumId) : showScreen(screen));
  const screen = state.activeScreen;
  const shellRef = useRef<HTMLDivElement>(null);
  const root = ['catalog', 'groups', 'profile', 'match'].includes(screen);
  const immersive = screen === 'recap' || state.justRegistered;
  const fallback: Partial<Record<ScreenName, ScreenName>> = {
    diary: state.diaryUserId && state.diaryUserId !== me?.id ? 'friend' : 'profile',
    swap: 'match', group: 'groups', fanclub: 'groups', artist: state.viewingFanClub?.id === state.currentArtist?.id && state.viewingFanClub ? 'groups' : 'catalog', concerts: 'catalog',
    history: state.historyOrigin === 'rate' ? 'rate' : state.historyOrigin === 'profile' ? 'profile' : 'catalog',
    settings: 'profile', profileSettings: 'profile', stats: 'profile', later: 'profile',
  };
  const brand = root
    ? <button className="logo" onClick={() => showScreen('catalog')}><span className="mk" />hearmeout</button>
    : <button className="back47" aria-label={t('artist.back')} onClick={() => goBack(fallback[screen] ?? 'catalog')}><i className="arr47" /></button>;
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const meta = document.querySelector<HTMLMetaElement>('#hmo-theme-color');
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
    if (process.env.NODE_ENV === 'development' && document.documentElement.dataset.dockMaterial === 'glass') {
      shell.dataset.dockMaterial = 'glass';
    }
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncKeyboard = () => {
      const keyboard = viewport.scale < 1.05 && isEditing(document.activeElement)
        && document.documentElement.clientHeight - viewport.height > 100;
      shell.toggleAttribute('data-keyboard', keyboard);
    };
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
  const navItems = useNavItems();
  // History lights up "Rate" only when it was opened from the Rate screen
  // (prototype: histFrom === 'rate').
  const activeGroup = state.activeScreen === 'history' ? (state.historyOrigin === 'rate' ? 'rate' : null) : NAV_GROUP[state.activeScreen];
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
      {/* Desktop top bar — identical structure in both designs (spec 2.4/15.1), skin only differs via CSS */}
      {!immersive && <>
      <div className="nav">
        {brand}
        {!inbox && <nav aria-label={t('nav.main')} onMouseDown={focusNavButton}>
          {navItems.map((item) => (
            <button key={item.screen} onPointerEnter={() => warmScreen(item.screen)} onPointerDown={() => warmScreen(item.screen)} onFocus={() => warmScreen(item.screen)} className={activeGroup === item.screen ? 'on' : ''} aria-current={activeGroup === item.screen ? 'page' : undefined} onClick={() => goToNavItem(item.screen)}>
              {t(item.labelKey)}
            </button>
          ))}
        </nav>}
        <div className="topr">
          <TopButtons />
        </div>
      </div>

      {/* Mobile header (both designs) */}
      <header className="mobtop">
        {brand}
        <div className="topr">
          <TopButtons />
        </div>
      </header>

      </>}

      <main id="main" tabIndex={-1}>{children}</main>
      </div>

      {/* Phone: the bottom menu, with the preview bar sliding out of its top
          (one glass block, a thin line between). The mini-player takes
          priority over the now-playing bar while active (spec 13.17.2). */}
      {!immersive && !inbox && <div className={`dock24${barShown ? ' on' : ''}`}>
      <GlobalPlayer shown={barShown} />
      {root && <nav className="tabbar" aria-label={t('nav.main')}>
        {TAB_SCREENS.map((screen) => (
          <button key={screen} onPointerEnter={() => warmScreen(screen)} onPointerDown={() => warmScreen(screen)} onFocus={() => warmScreen(screen)} className={activeGroup === screen ? 'on' : ''} aria-current={activeGroup === screen ? 'page' : undefined} onClick={() => { if (state.activeScreen !== screen) tapFeedback(); showScreen(screen); }}>
            {TAB_ICON[screen]}
            <span className="sr">{t(TAB_LABEL[screen]!)}</span>
          </button>
        ))}
        {/* Your profile, as your photo, at the end of the bar. */}
        {me && (
          <button onPointerEnter={() => warmScreen('profile')} onPointerDown={() => warmScreen('profile')} onFocus={() => warmScreen('profile')} className={`tbp${activeGroup === 'profile' ? ' on' : ''}`} onClick={() => { if (screen !== 'profile') tapFeedback(); showScreen('profile'); }} aria-label={t('nav.profile')} aria-current={activeGroup === 'profile' ? 'page' : undefined}>
            <span className="avt" style={{ ...userAvatarStyle(me), backgroundSize: 'cover' }}>{!me.avatarUrl && <Initial name={me.name} />}</span>
            {friendRequests.incoming.length > 0 && <span className="badge" aria-hidden="true">{friendRequests.incoming.length}</span>}
          </button>
        )}
      </nav>}
      </div>}

      <Toast />
    </div>
  );
}
