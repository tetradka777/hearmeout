'use client';

import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { motionAllowed } from '@/lib/motionQuality';
import { observeMotionContent } from '@/lib/interactionMotion';
import dynamic from 'next/dynamic';
import { useApp } from '@/lib/AppContext';
import { useWheelRows } from '@/lib/hooks';
import type { Device, ScreenName } from '@/lib/types';
import { RedesignShell } from './redesign/Shell';
import { HomeScreen } from './screens/HomeScreen';
import { loadRateScreen, loadMatchScreen, loadGroupsScreen, loadDiscoverScreen, loadProfileScreen } from './screenModules';
const RateScreen = dynamic(loadRateScreen);
// The welcome tour is shown once per account: its own chunk too.
const OnboardingScreen = dynamic(() => import('./OnboardingScreen').then((m) => m.OnboardingScreen));
import { markNav } from '@/lib/navQuiet';
import { useMotionVariant } from '@/lib/useMotionVariant';
import { ScrollMemory } from '@/lib/scrollMemory';
import { ScreenLoading } from './ui/Loading';
import { useSharedFeed } from '@/lib/useSharedFeed';
import { useOnlineStatus } from '@/lib/useOnlineStatus';

// Home is in the first bundle; every other screen is
// its own chunk, requested on first opening. Visited screens stay mounted
// so navigation back preserves their data without preloading private pages.
const loadHistoryScreen = () => import('./screens/HistoryScreen').then((m) => m.HistoryScreen);
const loadRecapScreen = () => import('./screens/RecapScreen').then((m) => m.RecapScreen);
const loadArtistScreen = () => import('./screens/ArtistScreen').then((m) => m.ArtistScreen);
const loadFriendScreen = () => import('./screens/FriendScreen').then((m) => m.FriendScreen);
const loadStatsScreen = () => import('./screens/StatsScreen').then((m) => m.StatsScreen);
const loadGroupScreen = () => import('./screens/GroupScreen').then((m) => m.GroupScreen);
const loadSettingsScreen = () => import('./screens/SettingsScreen').then((m) => m.SettingsScreen);
const loadStatesScreen = () => import('./screens/StatesScreen').then((m) => m.StatesScreen);
const loadConcertsScreen = () => import('./screens/ConcertsScreen').then((m) => m.ConcertsScreen);
const loadConcertAddScreen = () => import('./screens/ConcertAddScreen').then((m) => m.ConcertAddScreen);
const loadFestivalScreen = () => import('./screens/ConcertAddScreen').then((m) => m.FestivalScreen);
const loadAlbumSwapScreen = () => import('./screens/AlbumSwapScreen').then((m) => m.AlbumSwapScreen);
const HistoryScreen = dynamic(loadHistoryScreen);
const RecapScreen = dynamic(loadRecapScreen);
const ProfileScreen = dynamic(loadProfileScreen);
const ArtistScreen = dynamic(loadArtistScreen);
const FriendScreen = dynamic(loadFriendScreen);
const StatsScreen = dynamic(loadStatsScreen);
const MatchScreen = dynamic(loadMatchScreen);
const GroupsScreen = dynamic(loadGroupsScreen);
const GroupScreen = dynamic(loadGroupScreen);
const DiscoverScreen = dynamic(loadDiscoverScreen);
const EditProfileScreen = dynamic(() => import("./screens/EditProfileScreen").then(m => m.EditProfileScreen));
const ProfileSettingsScreen = dynamic(() => import("./screens/ProfileSettingsScreen").then(m => m.ProfileSettingsScreen));
const NotificationsScreen = dynamic<{ device: Device }>(() => import("./screens/NotificationsScreen").then(m => m.NotificationsScreen));
const SettingsScreen = dynamic(loadSettingsScreen);
const StatesScreen = dynamic(loadStatesScreen);
const ConcertAddScreen = dynamic(loadConcertAddScreen);
const ConcertsScreen = dynamic(loadConcertsScreen);
const FestivalScreen = dynamic(loadFestivalScreen);
const AlbumSwapScreen = dynamic(loadAlbumSwapScreen);

// Every screen mounts the first time it is opened and stays mounted after
// (shown/hidden, not unmounted/remounted) so in-progress state — draft
// reviews, scroll position, form inputs — survives switching away and back.
const SCREENS: { name: ScreenName; Component: ComponentType<{ device: Device }> }[] = [
  { name: 'catalog', Component: HomeScreen },
  { name: 'rate', Component: RateScreen },
  { name: 'history', Component: HistoryScreen },
  { name: 'recap', Component: RecapScreen },
  { name: 'profile', Component: ProfileScreen },
  { name: 'artist', Component: ArtistScreen },
  { name: 'friend', Component: FriendScreen },
  { name: 'stats', Component: StatsScreen },
  { name: 'match', Component: MatchScreen },
  { name: 'groups', Component: GroupsScreen },
  { name: 'group', Component: GroupScreen },
  { name: 'concerts', Component: ConcertsScreen },
  { name: 'discover', Component: DiscoverScreen },
  { name: 'editProfile', Component: EditProfileScreen },
  { name: 'profileSettings', Component: ProfileSettingsScreen },
  { name: 'settings', Component: SettingsScreen },
  { name: 'notifications', Component: NotificationsScreen },
  ...(process.env.NODE_ENV === 'development' ? [{ name: 'states' as const, Component: StatesScreen }] : []),
  { name: 'concertAdd', Component: ConcertAddScreen },
  { name: 'festival', Component: FestivalScreen },
  { name: 'swap', Component: AlbumSwapScreen },
];

function ScreenFrame({active,route,direction,children}: {active:boolean;route:'a'|'b';direction:string;children:ReactNode}) {
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(active&&ref.current)return observeMotionContent(ref.current,motionAllowed);
  },[active,route]);
  return <div ref={ref} className="shell59screen" data-motion-route={active?route:undefined} data-motion-direction={direction} hidden={!active}>{children}</div>;
}

export function AppShell() {
  const { state, t } = useApp();
  const online = useOnlineStatus();
  useWheelRows();
  useSharedFeed();

  // A screen mounts the first time it's opened and then stays mounted
  // (hidden), so its state still survives switching away and back. Mounting
  // all fourteen at start-up made every one of them load its data at once
  // (dozens of requests) while only one screen was visible. The shared
  // feed above serves the activity strip without mounting a hidden Home.
  // Album and score editor share one mounted instance; each has its own URL and scroll key.
  const renderedScreen = state.activeScreen === 'albumRating' ? 'rate' : state.activeScreen;
  const [visited, setVisited] = useState<Set<ScreenName>>(() => new Set<ScreenName>([renderedScreen]));
  if (!visited.has(renderedScreen)) setVisited(new Set(visited).add(renderedScreen));
  useEffect(() => {
    markNav();
  }, [state.activeScreen]);

  // Each page keeps its scroll position (lib/scrollMemory): switching
  // sections and coming back returns to the same place; a page not seen
  // before (another album, another friend) opens at the top. An in-screen
  // filter/setting change doesn't change the page, so it never scrolls.
  const pageKey = state.justRegistered ? 'onboarding'
    : (state.activeScreen === 'rate' || state.activeScreen === 'albumRating') ? `${state.activeScreen}:${state.currentAlbumId ?? ''}`
    : state.activeScreen === 'friend' ? `friend:${state.viewingUserId ?? ''}`
    : state.activeScreen === 'festival' ? `festival:${state.viewingFestival ?? ''}`
    : state.activeScreen === 'swap' ? `swap:${state.swapFriendId}:${state.currentSwapId}`
    : state.activeScreen === 'group' ? `group:${state.viewingGroupId ?? ''}`
    : state.activeScreen === 'concerts' ? `concerts:${state.viewingConcerts?.name ?? ''}`
    : state.activeScreen === 'artist' ? `artist:${state.currentArtist?.id ?? ''}`
    : state.activeScreen === 'recap' ? `recap:${state.recapViewUserId}`
    : state.activeScreen;
  const motionVariant = useMotionVariant(pageKey);
  return (
    <ScrollMemory pageKey={pageKey}><RedesignShell>
      {/* Onboarding is a page in the main column (vOnboarding), shown in
          place of the active screen while the welcome tour is open. */}
      {state.justRegistered && <OnboardingScreen />}
      {!online && <div className="connection14" role="status"><i aria-hidden="true"/><span>{t('app.offlineLoaded')}</span></div>}
      {SCREENS.map(({ name, Component }) => (
        <ScreenFrame key={name} active={renderedScreen === name && !state.justRegistered} route={motionVariant} direction={state.navAction}>
          {/* Each screen waits for its code on its own: without a boundary a
              screen whose chunk hadn't arrived yet (opened, or mounted in the
              background) froze the whole app until it did. */}
          {(visited.has(name) || renderedScreen === name) && (
            <Suspense fallback={<ScreenLoading screen={name} />}>
              <Component key={name === 'rate' ? state.currentAlbumId : name === 'artist' ? state.currentArtist?.source + ':' + state.currentArtist?.id : name === 'festival' ? state.viewingFestival : name} device={state.view} />
            </Suspense>
          )}
        </ScreenFrame>
      ))}
    </RedesignShell></ScrollMemory>
  );
}
