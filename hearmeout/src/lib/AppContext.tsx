'use client';
import { forgetArt } from './artStorage';
import { edition, type Confirmations } from './legalPolicy';

import { DEFAULT_PALETTE } from './palettes';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setNumberLanguage } from './numberFormat';
import { ALBUMS } from './data';
import { pickLanguage, translate, type Language, type TranslationKey } from './i18n';
import { useLoadedLanguage } from './useLoadedLanguage';
import { clearStatsCache } from './statsClientCache';
import { validRatingHistory } from './ratingInput';
import { mergeMeDetails } from './meBootstrap';
import { whenStartupReady } from './startupReadiness';
import { cachedJson, invalidateJson, ownerVersion, jsonAge, peekJson, setJsonCacheOwner, storeJson } from './cachedJson';
import { laterRemindReady, openLaterReminder } from './laterRemind';
import { storeAlbums, storedAlbums } from './albumStore';
import { listeningDayLabel } from './homePresentation';
import { completedWeekRange } from './weeks';
import type {
  Album, AlbumRatingInfo, AppNotification, ArtistState, Device, FeedResponse, FriendRequest, LaterItem, LovedItem, LovedItemType, Me, RatingRecord, RecapData, RecapPeriod, ScreenName, SpotifyArtistAlbum,
} from './types';
import type { AlbumDetail } from './spotifyCatalog';
import { type Design, type Mode, type TimeFormat, type WeekStart } from './palettes';
import { PENDING_INVITE_KEY, PENDING_INVITE_NAME_KEY } from './pendingInvite';


// Full detail (real tracklist + primary artist id) for an on-demand album —
// one recap track, a friend's top-4 pick, an artist's discography entry —
// that isn't already sitting in the local catalog or a loaded home section.
// Artist page requests in flight, by Spotify id (see openSpotifyArtist).
const artistRequests = new Map<string, Promise<unknown>>();

function albumDetailToAlbum(d: AlbumDetail, overrideId?: string): Album {
  // Live data replaces the catalog entry in liveAlbums, so keep the
  // catalog's genre when Spotify has none — an empty bucket here used to
  // drop catalog albums out of the taste fingerprint.
  const catalog = ALBUMS.find((x) => x.id === (overrideId ?? d.id) || x.spotifyId === d.id);
  return {
    id: overrideId ?? d.id,
    spotifyId: d.id,
    title: d.title,
    artist: d.artist,
    artistId: d.artistId,
    year: d.year ?? 0,
    genre: catalog?.genre ?? '',
    genreBucket: catalog?.genreBucket || d.genreBucket || '',
    cover: d.cover ?? undefined,
    tracklist: d.tracklist.map((t) => t.title),
    trackDurations: d.tracklist.map((t) => t.durationMs ?? null),
  };
}

type SortBy = 'year' | 'genre' | 'artist';
type AuthStatus = 'pending' | 'loading' | 'anonymous' | 'ready' | 'error';

// Every screen — the 7 top-level tabs included — gets a real browser-
// history entry and URL, so the browser's own back/forward buttons work
// everywhere on the site, not just on "content" pages.
const ALL_SCREENS = new Set<ScreenName>([
  'notifications', 'catalog', 'rate', 'albumRating', 'history', 'recap', 'profile', 'editProfile', 'profileSettings', 'artist', 'friend', 'match', 'stats', 'groups', 'group', 'fanclub', 'concerts', 'concertAdd', 'festival', 'discover', 'settings', 'swap',
]);

// What's stored as `history.state` for one entry — enough to restore that
// screen on popstate without re-deriving it from the URL. `hmoDepth` is how
// browser back/forward tell whether there's an in-app entry to actually pop
// to (see goBack/closeRecap below) — it's read back off `history.state`
// itself (not a ref) so it stays correct even after real back/forward.
type ScreenSnapshot = {
  activeScreen: ScreenName;
  hmoDepth: number;
  currentAlbumId?: string;
  diaryAlbumId?: string;
  diaryUserId?: string;
  currentSwapId?: string;
  swapFriendId?: string;
  viewingUserId?: string;
  viewingGroupId?: string;
  fanClubId?: string;
  fanClubName?: string;
  concertsName?: string;
  concertsArtistId?: string;
  festivalId?: string;
  recapViewUserId?: string;
  recapOrigin?: ScreenName;
  recapPeriod?: RecapPeriod;
  artistId?: string;
  artistName?: string;
  artistSource?: 'spotify' | 'musicbrainz';
};

function currentHistoryDepth(): number {
  if (typeof window === 'undefined') return 0;
  return (window.history.state as ScreenSnapshot | null)?.hmoDepth ?? 0;
}

function urlForSnapshot(snap: Omit<ScreenSnapshot, 'hmoDepth'>): string {
  switch (snap.activeScreen) {
    case 'catalog': return '/';
    case 'rate': case 'albumRating': return `/?screen=${snap.activeScreen}&id=${encodeURIComponent(snap.currentAlbumId || '')}`;
    case 'diary': return `/?screen=diary${snap.diaryAlbumId ? `&album=${encodeURIComponent(snap.diaryAlbumId)}` : ''}${snap.diaryUserId ? `&user=${encodeURIComponent(snap.diaryUserId)}` : ''}`;
    case 'swap': return `/?screen=swap${snap.swapFriendId ? `&friend=${encodeURIComponent(snap.swapFriendId)}` : ''}${snap.currentSwapId ? `&id=${encodeURIComponent(snap.currentSwapId)}` : ''}`;
    case 'friend': return `/?screen=friend&id=${encodeURIComponent(snap.viewingUserId || '')}`;
    case 'group': return `/?screen=group&id=${encodeURIComponent(snap.viewingGroupId || '')}`;
    case 'fanclub': return `/?screen=fanclub&id=${encodeURIComponent(snap.fanClubId || '')}&name=${encodeURIComponent(snap.fanClubName || '')}`;
    case 'festival': return `/?screen=festival&id=${encodeURIComponent(snap.festivalId || '')}`;
    case 'concerts': return `/?screen=concerts&name=${encodeURIComponent(snap.concertsName || '')}${snap.concertsArtistId ? `&id=${encodeURIComponent(snap.concertsArtistId)}` : ''}`;
    case 'recap': return `/?screen=recap&id=${encodeURIComponent(snap.recapViewUserId || '')}${snap.recapPeriod ? '&period=' + snap.recapPeriod : ''}`;
    case 'artist': return `/?screen=artist&id=${encodeURIComponent(snap.artistId || '')}&source=${snap.artistSource}&name=${encodeURIComponent(snap.artistName || '')}${snap.fanClubId ? '&tab=club' : ''}`;
    default: return `/?screen=${snap.activeScreen}`;
  }
}

// Called right after patching a screen into view — adds one entry the
// browser's back button will actually stop on. Every screen goes through
// this, main tabs included: clicking Home → Match → Stats pushes three
// stops, same as any other site's navigation.
function pushScreenHistory(snap: Omit<ScreenSnapshot, 'hmoDepth'>) {
  if (typeof window === 'undefined') return;
  const full: ScreenSnapshot = { ...snap, hmoDepth: currentHistoryDepth() + 1 };
  window.history.pushState(full, '', urlForSnapshot(full));
}
// Keeps an already-pushed entry's stored data fresh in place (e.g. once an
// artist finishes loading, or seeding the very first entry on mount)
// without adding a new one.
function replaceScreenHistory(snap: Omit<ScreenSnapshot, 'hmoDepth'>) {
  if (typeof window === 'undefined') return;
  const full: ScreenSnapshot = { ...snap, hmoDepth: currentHistoryDepth() };
  window.history.replaceState(full, '', urlForSnapshot(full));
}

type AppState = {
  authStatus: AuthStatus;
  language: Language;
  view: Device;
  activeScreen: ScreenName;
  // 'push' (nav tabs, forward links, opening an album/artist/friend/etc.)
  // always opens the destination at its top. 'pop' (an explicit "← Назад"
  // button) restores whatever scroll position the destination was left at.
  // AppShell reads this once per activeScreen change to decide which.
  navAction: 'push' | 'pop';
  currentAlbumId: string;
  diaryAlbumId: string;
  diaryUserId: string;
  currentSwapId: string;
  swapFriendId: string;
  viewingUserId: string;
  viewingGroupId: string;
  // The fan club page: the artist's Spotify id and name.
  viewingFanClub: { id: string; name: string } | null;
  // One artist's concerts page (from Discover → concerts).
  viewingConcerts: { name: string; id: string | null } | null;
  viewingFestival: string | null;
  recapPeriod: RecapPeriod;
  recapSeasonKey: string | null;
  recapOffset: number;
  recapViewUserId: string;
  recapOrigin: ScreenName;
  // Which screen actually opened History, so its back-crumb and nav
  // highlight can match the prototype's "label by entry point" instead of
  // a hardcoded destination (redesign fix B6). null = opened directly from
  // the nav tab or the quick-rate FAB, not from a specific other screen.
  historyOrigin: 'profile' | 'rate' | null;
  searchQuery: string;
  activeGenre: string;
  sortBy: SortBy;
  ratingValue: number;
  ratingDraftText: string;
  historyQuery: string;
  currentArtist: ArtistState | null;
  toast: string | null;
  // True for the rest of this session right after a fresh signup, so
  // AppGate can show the onboarding wizard once instead of dropping the
  // new account straight into an empty catalog. Never persisted.
  justRegistered: boolean;
};

type AppContextValue = {
  state: AppState;
  language: Language;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  albums: Album[];
  me: Me | null;
  albumRatings: Record<string, AlbumRatingInfo>;
  spotifyCovers: Record<string, string>;
  liveAlbums: Record<string, Album>;
  failedAlbumIds: Record<string, true>;
  myRatings: RatingRecord[];
  feed: FeedResponse | null;
  setFeed: (feed: FeedResponse | null) => void;
  lovedItems: LovedItem[];
  lovePending: (type: LovedItemType, title: string, artist?: string | null) => boolean;
  weekUnavailable: boolean;
  feedFailed: boolean;
  setFeedFailed: (failed: boolean) => void;
  ratingsStatus: "pending" | "ready" | "failed";
  inboxStatus: "pending" | "ready" | "failed";
  toggleLoved: (type: LovedItemType, title: string, artist?: string | null, itemId?: string | null, cover?: string | null) => Promise<void>;
  laterItems: LaterItem[];
  refreshLater: () => Promise<void>;
  toggleLaterAlbum: (albumId: string, title: string, artist: string, cover?: string | null) => Promise<void>;
  toggleLaterTrack: (albumId: string, trackIndex: number, title: string, artist: string, cover?: string | null) => Promise<void>;
  removeLaterItem: (id: number) => Promise<boolean>;
  removeAllLater: () => Promise<boolean>;
  friendRequests: { incoming: FriendRequest[]; outgoing: FriendRequest[] };
  recapCache: Record<string, RecapData>;
  recapLocked: Record<string, true>;
  reviewsVersion: number;
  showScreen: (name: ScreenName) => void;
  viewHistory: (origin?: 'profile' | 'rate' | null) => void;
  goBack: (name: ScreenName) => void;
  openAlbum: (id: string) => void;
  openAlbumRating: (id: string) => void;
  openDiary: (albumId?: string, userId?: string) => void;
  openSwap: (friendId: string, swapId?: string) => void;
  viewFriend: (id: string) => void;
  viewGroup: (id: string) => void;
  openFanClub: (id: string, name: string) => void;
  openConcerts: (name: string, id: string | null) => void;
  openFestival: (eventId: string) => void;
  // `period` switches the recap to that period's latest window (the Home
  // and Stats recap tiles open the weekly recap, spec 6.12); omitted, the
  // screen keeps whatever period it was last on.
  openRecap: (userId: string, period?: RecapPeriod) => void;
  closeRecap: () => void;
  setSearchQuery: (q: string) => void;
  setActiveGenre: (g: string) => void;
  setSortBy: (s: SortBy) => void;
  setHistoryQuery: (q: string) => void;
  setRecapPeriod: (p: RecapPeriod) => void;
  setRecapSeasonKey: (key: string | null) => void;
  setRecapOffset: (o: number) => void;
  setRatingValue: (v: number) => void;
  setRatingDraftText: (t: string) => void;
  retryRatings: () => void;
  publishRating: (albumId: string, stars: number, review: string, tags?: string[], reviewVisibility?: 'public' | 'friends', publishLegacy?: boolean, queueOnly?: boolean) => Promise<boolean>;
  ensureRecap: (userId: string, period: RecapPeriod, seasonKey?: string | null, offset?: number) => void;
  registerWithPassword: (name: string, password: string, choices: Confirmations) => Promise<void>;
  dismissOnboarding: (silent?: boolean) => void;
  replayOnboarding: () => void;
  loginWithPassword: (handle: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
  updateProfileName: (name: string) => Promise<boolean>;
  updateProfileHandle: (handle: string) => Promise<boolean>;
  updateAvatar: (dataUrl: string) => Promise<boolean>;
  updateBanner: (dataUrl: string) => Promise<void>;
  updateLanguage: (language: Language) => Promise<void>;
  updateRegion: (region: string | null) => Promise<void>;
  updateRegionAuto: (regionAuto: boolean) => Promise<void>;
  updateOpenProfile: (isOpenProfile: boolean) => Promise<void>;
  updateAppearance: (updates: Partial<{
    design: Design; mode: Mode; tickerEnabled: boolean; motionEnabled: boolean;
    timeFormat: TimeFormat; weekStart: WeekStart;
  }>) => Promise<void>;
  updatePinnedAlbums: (ids: string[] | null) => Promise<boolean>;
  updatePrivacy: (updates: Partial<{
    ratingsVisible: boolean; shareLive: boolean; publicReviews: boolean; discoverable: boolean;
    notifyReleasesMine: boolean; notifyReleasesPopular: boolean;
  }>) => Promise<void>;
  addFriend: (handle: string) => Promise<void>;
  respondToFriendRequest: (requestId: number, action: 'accept' | 'decline' | 'cancel') => Promise<void>;
  removeFriend: (friendId: string) => Promise<boolean>;
  // In-app notifications (migration 021): a friend's "hi" and shared
  // recaps. Polled together with friend requests.
  notifications: { items: AppNotification[]; unread: number };
  markNotificationsRead: () => Promise<void>;
  sendHi: (friendId: string) => Promise<boolean>;
  shareRecapWithFriends: (period: RecapPeriod, offset: number) => Promise<boolean>;
  syncSpotify: () => Promise<void>;
  onSpotifyConnected: () => Promise<void>;
  importStreamingHistory: (files: File[]) => Promise<{ imported: number; skipped: number; errors: string[] } | null>;
  openArtist: (mbid: string, name: string, fromHistory?: boolean) => Promise<void>;
  openSpotifyArtist: (id: string, name?: string, fromHistory?: boolean, club?: boolean) => Promise<void>;
  ensureLiveAlbum: (id: string, spotifyId?: string) => void;
  showToast: (msg: string) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

const initialState: AppState = {
  authStatus: 'loading',
  language: 'en',
  view: 'mobile',
  activeScreen: 'catalog',
  navAction: 'push',
  currentAlbumId: ALBUMS[0]?.id ?? '',
  diaryAlbumId: '',
  diaryUserId: '',
  currentSwapId: '',
  swapFriendId: '',
  viewingUserId: '',
  viewingGroupId: '',
  viewingFanClub: null,
  viewingConcerts: null,
  viewingFestival: null,
  recapPeriod: 'week',
  recapSeasonKey: null,
  recapOffset: 0,
  recapViewUserId: 'me',
  recapOrigin: 'catalog',
  historyOrigin: null,
  searchQuery: '',
  activeGenre: 'all',
  sortBy: 'year',
  ratingValue: 0,
  ratingDraftText: '',
  historyQuery: '',
  currentArtist: null,
  toast: null,
  justRegistered: false,
};

// Chrome doesn't recompute colours written as color-mix(… currentColor …)
// (muted text, hairlines, soft fills — 46 places in components.css) when the
// inherited colour changes: after a light ↔ dark switch muted text kept the
// old theme's colour, dark on dark, until a reload. A moment of display:none
// on the app root makes it recompute everything; the scroll position is
// kept.
function restyleAfterThemeChange(): void {
  const el = document.querySelector<HTMLElement>('.rd');
  if (!el) return;
  const y = window.scrollY;
  const prev = el.style.display;
  el.style.display = 'none';
  void el.offsetHeight;
  el.style.display = prev;
  window.scrollTo(0, y);
}

// Recaps exist only for finished periods — the last week and the one
// before, the last month and the one before, the last two seasons — so a
// period opens on its latest finished window (a month on last month; a
// season is picked on the recap screen). "day" isn't offered any more and
// falls back to the week.
// Recaps are weekly (last week and the week before) plus the year in
// review in December and January: any other period asked for — a Home or
// Stats tile, a ?period= link — opens last week.
function recapWindow(p: RecapPeriod): { recapPeriod: RecapPeriod; recapSeasonKey: null; recapOffset: number } {
  return { recapPeriod: p === 'year' ? 'week' : p, recapSeasonKey: null, recapOffset: 0 };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [me, setMe] = useState<Me | null>(null);
  const [albumRatings, setAlbumRatings] = useState<Record<string, AlbumRatingInfo>>({});
  const [spotifyCovers, setSpotifyCovers] = useState<Record<string, string>>({});
  const [myRatings, setMyRatings] = useState<RatingRecord[]>([]);
  const [weekUnavailable, setWeekUnavailable] = useState(false);
  const [feedFailed, setFeedFailed] = useState(false);
  const [ratingsStatus, setRatingsStatus] = useState<"pending" | "ready" | "failed">("pending");
  const [inboxStatus, setInboxStatus] = useState<"pending" | "ready" | "failed">("pending");
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [lovedItems, setLovedItems] = useState<LovedItem[]>([]);
  const [laterItems, setLaterItems] = useState<LaterItem[]>([]);
  const [friendRequests, setFriendRequests] = useState<{ incoming: FriendRequest[]; outgoing: FriendRequest[] }>({ incoming: [], outgoing: [] });
  const [notifications, setNotifications] = useState<{ items: AppNotification[]; unread: number }>({ items: [], unread: 0 });
  const [recapCache, setRecapCache] = useState<Record<string, RecapData>>({});
  const [recapLocked, setRecapLocked] = useState<Record<string, true>>({});
  const [reviewsVersion, setReviewsVersion] = useState(0);
  const [fetchedAlbums, setFetchedAlbums] = useState<Record<string, Album>>(storedAlbums);
  const [failedAlbumIds, setFailedAlbumIds] = useState<Record<string, true>>({});
  const requestedAlbumIds = useRef<Set<string>>(new Set());
  // Albums already fetched (this visit or kept from an earlier one): never asked again.
  const [initialAlbumIds] = useState(() => new Set(Object.keys(fetchedAlbums)));
  const knownAlbumIds = useRef(initialAlbumIds);
  const recapVersion = useRef(0);
  const requestedRecapKeys = useRef<Set<string>>(new Set());
  // <html lang> as the server set it from Accept-Language, read before the
  // effect below starts mirroring the interface language into it.
  const serverLang = useRef<string | null>(typeof document !== 'undefined' ? document.documentElement.lang : null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirrors `state` so callbacks that build a history snapshot right after
  // calling setState can read the just-computed value without needing
  // `state` itself in their dependency array (which would recreate them,
  // and every stable-identity callback here is already relied on elsewhere
  // via useCallback deps).
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const patch = useCallback((p: Partial<AppState>) => setState((s) => ({ ...s, ...p })), []);
  // Strings in English until the account language's dictionary has loaded.
  const textLanguage = useLoadedLanguage(state.language);
  const t = useCallback((key: TranslationKey, vars?: Record<string, string | number>) => translate(textLanguage, key, vars), [textLanguage]);

  const showToast = useCallback((msg: string) => {
    patch({ toast: msg });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => patch({ toast: null }), 1700);
  }, [patch]);

  const meRequest = useRef(0);
  const refreshMe = useCallback((signal?: AbortSignal, bootstrap = false) => {
    const request = ++meRequest.current;
    const valid = () => !signal?.aborted && request === meRequest.current;
    return fetch(bootstrap ? '/api/me?bootstrap=1' : '/api/me', { signal }).then(async res => {
      if (!valid()) return;
      if(res.status===428) {
        setJsonCacheOwner(null);
        setMe(null);
        patch({authStatus:'pending'});
        return;
      }
      if (res.status === 401 || res.status === 404) {
        setJsonCacheOwner(null);
        setMe(null);
        // Signed out: the language the server picked from the browser (<html lang>),
        // not always English.
        patch({ authStatus: 'anonymous', language: pickLanguage([serverLang.current || navigator.language]) });
        return;
      }
      if (!res.ok) { if (!peekJson<Me>('/api/me')) patch({ authStatus: 'error' }); return; }
      const data: Me = await res.json();
      if (!valid()) return;
      if (peekJson<Me>('/api/me')?.id !== data.id) {
        // Its collections must not survive confirmation of a different owner.
        setMyRatings([]);
        setRatingsStatus("pending");
        setInboxStatus("pending");
        setFeedFailed(false);
        setWeekUnavailable(false);
        setLovedItems([]);
        setLaterItems([]);
        setAlbumRatings({});
        setFeed(null);
        setFriendRequests({ incoming: [], outgoing: [] });
        setNotifications({ items: [], unread: 0 });
        setRecapCache({});
        setRecapLocked({});
        recapVersion.current++;
        requestedRecapKeys.current.clear();
        clearStatsCache();
      }
      setJsonCacheOwner(data.id);
      storeJson('/api/me', data);
      setMe(data);
      patch({ authStatus: 'ready', language: data.language });
      // Keep the account's time zone current (the evening streak reminder).
      const tz = new Date().getTimezoneOffset();
      const generation = ownerVersion();
      const current = () => valid() && generation === ownerVersion() && peekJson<Me>('/api/me')?.id === data.id;
      whenStartupReady(() => {
        if (!current()) return;
        if (data.tzOffset !== tz) void fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tzOffset: tz }) }).catch(() => {});
        if (data.profileDetailsStatus !== 'loading') return;
        const fail = () => {
          if (!current()) return;
          setMe(prev => prev?.id === data.id ? { ...prev, profileDetailsStatus: 'failed' } : prev);
        };
        void fetch('/api/me', { signal: AbortSignal.timeout(20000) }).then(async response => {
          if (!current()) return;
          if (response.status === 401 || response.status === 404 || response.status === 428) {
            setJsonCacheOwner(null);
            setMe(null);
            patch({ authStatus: response.status === 428 ? 'pending' : 'anonymous' });
            return;
          }
          if (!response.ok) { fail(); return; }
          const full: Me = await response.json();
          if (!current()) return;
          if (full.id !== data.id || full.profileDetailsStatus) { fail(); return; }
          const merged = mergeMeDetails(peekJson<Me>('/api/me') ?? null, full);
          if (merged) storeJson('/api/me', merged);
          setMe(prev => mergeMeDetails(prev, full));
        }).catch(fail);
      });
    }).catch(() => {
      if (!valid()) return;
      if (!peekJson<Me>('/api/me')) patch({ authStatus: 'error' });
    });
  }, [patch]);

  const refreshAlbumRatings = useCallback(async (force = true) => {
    // Server-side (the view is closed to the browser's anon key, migration 022).
    // A failed request keeps the averages on screen instead of blanking them.
    const data = await cachedJson<{ album_id: string; avg_stars: number; ratings_count: number }[]>('/api/albums/summary', { force });
    if (!Array.isArray(data)) return;
    const map: Record<string, AlbumRatingInfo> = {};
    for (const row of data) {
      map[row.album_id as string] = { avg: Number(row.avg_stars), count: Number(row.ratings_count) };
    }
    setAlbumRatings(map);
  }, []);

  const ratingsRequest = useRef(0);
  const refreshMyRatings = useCallback((active: () => boolean = () => true) => {
    const account = ownerVersion();
    const request = ++ratingsRequest.current;
    return cachedJson<unknown>('/api/ratings/mine', { sensitive: true, timeoutMs: 20000 }).then(rows => {
      if (!active() || account !== ownerVersion() || request !== ratingsRequest.current) return;
      if (!validRatingHistory(rows)) {
        setRatingsStatus('failed');
        return;
      }
      setMyRatings(rows);
      setRatingsStatus('ready');
    });
  }, []);
  const retryRatings = useCallback(() => {
    setRatingsStatus('pending');
    void refreshMyRatings();
  }, [refreshMyRatings]);

  // A toggle is not idempotent. Lock synchronously, including clicks from a
  // second surface, and reconcile even when the acknowledgement was lost.
  const loveLocks = useRef(new Set<string>());
  const [loving, setLoving] = useState<Set<string>>(() => new Set());
  const lovePending = useCallback((type: LovedItemType, title: string, artist?: string | null) =>
    loving.has(JSON.stringify([me?.id, type, title, artist ?? null])), [loving, me?.id]);

  const toggleLoved = useCallback(async (type: LovedItemType, title: string, artist?: string | null, itemId?: string | null, cover?: string | null) => {
    const key = JSON.stringify([me?.id, type, title, artist ?? null]);
    if (!me || loveLocks.current.has(key)) return;
    const generation = ownerVersion();
    setState(s => s.toast === "couldn’t confirm the update" ? { ...s, toast: null } : s);
    loveLocks.current.add(key);
    setLoving(new Set(loveLocks.current));
    try {
      const res = await fetch('/api/loved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, title, artist: artist ?? null, itemId: itemId ?? null, cover: cover ?? null }),
        signal: AbortSignal.timeout(15000),
      }).catch(() => null);
      if (generation !== ownerVersion()) return;
      invalidateJson('/api/loved');
      const data = await cachedJson<{ items: LovedItem[] }>('/api/loved', { force: true, sensitive: true });
      if (generation !== ownerVersion()) return;
      if (data?.items) setLovedItems(data.items);
      if (!res?.ok || !data?.items) showToast("couldn’t confirm the update");
    } finally {
      loveLocks.current.delete(key);
      setLoving(new Set(loveLocks.current));
    }
  }, [me, showToast]);

  const refreshLater = useCallback(async (force = true) => {
    const data = await cachedJson<{ items?: LaterItem[] }>('/api/later', { force });
    if (!data) return;
    setLaterItems(data.items || []);
  }, []);

  // A second tap would toggle the item back. Never replay a POST on reconnect.
  const pendingLater = useRef(new Set<string>());
  const toggleLater = useCallback(async (albumId: string, title: string, artist: string, cover?: string | null, trackIndex?: number) => {
    const type = trackIndex === undefined ? 'album' : 'track';
    const key = JSON.stringify([me?.id, albumId, trackIndex]);
    if (pendingLater.current.has(key)) return;
    const account = ownerVersion();
    pendingLater.current.add(key);
    try {
      const item = { type, albumId, title, artist, cover: cover ?? null, trackIndex };
      const res = await fetch('/api/later', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item),
      });
      if (!res.ok) throw new Error('later');
      const { saved, id } = await res.json();
      if (account !== ownerVersion()) return;
      await refreshLater();
      if (account !== ownerVersion()) return;
      showToast(saved ? t(type === 'album' ? 'toast.albumSavedLater' : 'toast.trackSavedLater') : t('toast.removedLater'));
      if (saved && id != null && laterRemindReady()) openLaterReminder({ id, type, title, artist, cover: cover ?? null });
    } catch {
      if (account === ownerVersion()) showToast(t('toast.laterFailed'));
    } finally {
      pendingLater.current.delete(key);
    }
  }, [me?.id, refreshLater, showToast, t]);
  const toggleLaterAlbum = useCallback((albumId: string, title: string, artist: string, cover?: string | null) =>
    toggleLater(albumId, title, artist, cover), [toggleLater]);
  const toggleLaterTrack = useCallback((albumId: string, trackIndex: number, title: string, artist: string, cover?: string | null) =>
    toggleLater(albumId, title, artist, cover, trackIndex), [toggleLater]);

  const removeLaterItem = useCallback(async (id: number) => {
    const res = await fetch(`/api/later/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) return false;
    await refreshLater();
    return true;
  }, [refreshLater]);

  const removeAllLater = useCallback(async () => {
    const res = await fetch('/api/later', { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) return false;
    await refreshLater();
    return true;
  }, [refreshLater]);

  const outgoingIdsRef = useRef<Set<number>>(new Set());
  const refreshFriendRequests = useCallback(async () => {
    const res = await fetch('/api/friends/requests').catch(() => null);
    if (!res?.ok) return;
    const data: { incoming: FriendRequest[]; outgoing: FriendRequest[] } = await res.json();
    // An outgoing request that disappeared was accepted (or declined) on
    // the other side — reload `me` so a new friend shows up without a reload.
    const nowOut = new Set(data.outgoing.map((r) => r.id));
    const resolved = [...outgoingIdsRef.current].some((id) => !nowOut.has(id));
    outgoingIdsRef.current = nowOut;
    setFriendRequests(data);
    if (resolved) refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const update = () => patch({ view: mq.matches ? 'mobile' : 'desktop' });
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [patch]);

  // Confirm the session before loading account-specific collections.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      setState(s => s.authStatus === "loading" ? { ...s, authStatus: "error" } : s);
    }, 20000);
    void refreshMe(controller.signal, true).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [refreshMe]);
  useEffect(() => {
    // The catalogue's covers hardly ever change: a copy under 6 h is kept.
    const age = jsonAge('/api/spotify/covers');
    if (age != null && age < 6 * 3600_000 && peekJson('/api/spotify/covers')) return;
    if (state.authStatus !== 'ready') return;
    let active = true;
    const cancel = whenStartupReady(() => {
      void cachedJson<Record<string, string>>('/api/spotify/covers')
        .then((d) => { if (active && d) setSpotifyCovers(d); })
        .catch(() => {});
    });
    return () => { active = false; cancel(); };
  }, [state.authStatus, me?.id]);

  useEffect(() => {
    if (state.authStatus !== 'ready' || !me?.id) return;
    let active = true;
    const load = <T,>(url: string, receive: (value: T) => void) => {
      void cachedJson<T>(url).then(value => {
        if (active && value != null) receive(value);
      });
    };
    void refreshMyRatings(() => active);
    const cancel = whenStartupReady(() => {
      load<{ items?: LovedItem[] }>('/api/loved', value => setLovedItems(value.items ?? []));
      load<{ album_id: string; avg_stars: number; ratings_count: number }[]>('/api/albums/summary', rows => {
        if (Array.isArray(rows)) setAlbumRatings(Object.fromEntries(rows.map(row => [row.album_id, { avg: Number(row.avg_stars), count: Number(row.ratings_count) }])));
      });
    });
    return () => { active = false; cancel(); };
  }, [state.authStatus, me?.id, refreshMyRatings]);

  // <html lang> follows the interface language (screen readers, hyphenation,
  // quotes); the server layout starts it from Accept-Language.
  useEffect(() => { document.documentElement.lang = state.language; }, [state.language]);
  // Number formatting (fmt1) reads the language synchronously, so set it
  // during render, before any screen formats a score.
  setNumberLanguage(state.language);

  // Keep existing design and motion preferences, ignoring legacy theme values.
  useEffect(() => {
    if (!me) return;
    const root = document.documentElement;
    const themeKey = () => `${root.dataset.design}|${root.dataset.palette}|${root.dataset.mode}`;
    const before = themeKey();
    root.dataset.design = me.design;
    root.dataset.palette = DEFAULT_PALETTE;
    root.dataset.mode = 'dark';
    if (before !== themeKey()) restyleAfterThemeChange();
    try {
      localStorage.setItem('hmo-appearance', JSON.stringify({
        design: me.design, mode: 'dark', motionEnabled: me.motionEnabled,
      }));
    } catch { /* ignore */ }

    // Motion is off when the account setting says so OR the OS asks for
    // reduced motion — the OS preference always wins over an account that
    // merely never touched the toggle, and this re-applies live if the OS
    // setting changes while the app is open.
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyMotion = () => {
      if (!me.motionEnabled || motionQuery.matches) root.dataset.motion = 'off';
      else delete root.dataset.motion;
    };
    applyMotion();
    motionQuery.addEventListener('change', applyMotion);

    return () => motionQuery.removeEventListener('change', applyMotion);
  }, [me]);

  // Friend requests arrive from other people, so they're re-checked when the
  // tab becomes visible again and once a minute while it's visible — not
  // only at sign-in (a request sent while you're on the page used to stay
  // invisible until a reload). Drives the "new requests" badge.
  useEffect(() => {
    if (state.authStatus !== 'ready') return;
    // Coming back to the tab fires both visibilitychange and focus: one
    // check is enough.
    let last = 0;
    const controller = new AbortController();
    const account = ownerVersion();
    let sequence = 0;
    const refreshInbox = () => {
      if (Date.now() - last < 5000) return;
      last = Date.now();
      refreshFriendRequests();
      const request = ++sequence;
      void fetch('/api/notifications', { signal: controller.signal }).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
        if (controller.signal.aborted || account !== ownerVersion() || request !== sequence) return;
        const valid = Array.isArray(d?.items) && Number.isInteger(d.unread) && d.unread >= 0
          && d.items.every((n: AppNotification) => n && ['release', 'album', 'hi', 'recap', 'comment', 'reaction', 'later'].includes(n.kind) && n.payload);
        if (valid) setNotifications(d);
        setInboxStatus(valid ? 'ready' : 'failed');
      });
    };
    const retryInbox = () => {
      last = 0;
      setInboxStatus('pending');
      refreshInbox();
    };
    window.addEventListener('hmo:retry-inbox', retryInbox);
    const cancelStartup = whenStartupReady(refreshInbox);
    const onVisible = () => { if (document.visibilityState === 'visible') refreshInbox(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = setInterval(onVisible, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('hmo:retry-inbox', retryInbox);
      cancelStartup();
      controller.abort();
      clearInterval(timer);
    };
  }, [state.authStatus, me?.id, refreshFriendRequests]);

  // Completes an invite-link visit (see app/invite/[id]/page.tsx) that
  // happened while logged out: that page stashes the inviter's id in
  // localStorage before sending the visitor to "/" to sign up, and once
  // auth is actually ready here, we send the friend request they started.
  // Spec 13.x: it's a normal pending request (both sides see it as
  // pending), not an instant friendship — unless the inviter had already
  // requested this person, in which case /api/friends accepts it.
  useEffect(() => {
    if (state.authStatus !== 'ready') return;
    let pendingId: string | null = null;
    try { pendingId = localStorage.getItem(PENDING_INVITE_KEY); } catch { /* ignore */ }
    if (!pendingId) return;
    try { localStorage.removeItem(PENDING_INVITE_KEY); localStorage.removeItem(PENDING_INVITE_NAME_KEY); } catch { /* ignore */ }
    fetch('/api/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: pendingId }) })
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (data?.status === 'accepted') { showToast(t('toast.friendAdded')); refreshMe(); }
        else if (data?.status === 'pending') { showToast(t('toast.friendRequestSent')); refreshFriendRequests(); }
      })
      .catch(() => {});
  }, [state.authStatus, showToast, t, refreshMe, refreshFriendRequests]);

  const registerWithPassword = useCallback(async (name: string, password: string, choices: Confirmations) => {
    const res = await fetch('/api/auth/signup', {
      signal: AbortSignal.timeout(20000),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password, choices, edition }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: null }));
      throw new Error(err.error || 'signup_failed');
    }
    await refreshMe();
    patch({ justRegistered: true });
  }, [refreshMe, patch]);

  const dismissOnboarding = useCallback((silent?: boolean) => { patch({ justRegistered: false }); if (!silent) showToast(t('onboarding.allSetToast')); }, [patch, showToast, t]);
  // Settings -> Account's "Replay" row (prototype: data-go="onboarding"
  // data-ob0="1") — OnboardingScreen's own step state is a plain useState
  // that starts at 1, so remounting it via justRegistered is enough to
  // restart from the first step.
  const replayOnboarding = useCallback(() => patch({ justRegistered: true }), [patch]);

  const loginWithPassword = useCallback(async (handle: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      signal: AbortSignal.timeout(20000),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: null }));
      throw new Error(err.error || 'login_failed');
    }
    await refreshMe(undefined, true);
  }, [refreshMe]);

  const logout = useCallback(async () => {
    const res=await fetch('/api/auth/logout', {method:'POST'}).catch(()=>null);
    if(!res?.ok){window.alert('Sign-out failed. Check your connection and try again.');return}
    setJsonCacheOwner(null);
    setMe(null);
    forgetArt();
    patch({ authStatus: 'anonymous' });
    location.replace('/');
  }, [patch]);

  // Signs out every device, this one included (/api/auth/logout-all).
  const logoutEverywhere = useCallback(async (): Promise<boolean> => {
    const res = await fetch('/api/auth/logout-all', { method: 'POST' }).catch(() => null);
    if (!res?.ok) return false;
    setJsonCacheOwner(null);
    setMe(null);
    forgetArt();
    patch({ authStatus: 'anonymous' });
    location.replace('/');
    return true;
  }, [patch]);

  const deleteAccount = useCallback(async (): Promise<boolean> => {
    const res = await fetch('/api/me', { method: 'DELETE', headers: {'Content-Type':'application/json'}, body: JSON.stringify({confirm:'DELETE'}) }).catch(()=>null);
    if (!res?.ok) return false;
    setJsonCacheOwner(null);
    setMe(null);
    forgetArt();
    patch({ authStatus: 'anonymous' });
    location.replace('/');
    return true;
  }, [patch]);

  const showScreen = useCallback((requested: ScreenName) => {
    const name = requested === 'diary' || requested === 'later' ? 'profile' : requested;
    patch({ activeScreen: name, navAction: 'push', ...(name === 'swap' ? { diaryAlbumId: '', diaryUserId: '', currentSwapId: '', swapFriendId: '' } : {}) });
    // Re-clicking the tab you're already on doesn't push a duplicate stop.
    const previous = stateRef.current;
    const clearsEntity = name === 'swap' && Boolean(previous.currentSwapId || previous.swapFriendId);
    if (previous.activeScreen !== name || clearsEntity) pushScreenHistory({ activeScreen: name });
  }, [patch]);
  // History doubles as both a top-level nav destination and a screen
  // opened from Profile or Rate — the crumb label, its target and whether
  // the nav lights up "Rate" all depend on which (redesign fix B6).
  const viewHistory = useCallback((origin: 'profile' | 'rate' | null = null) => {
    patch({ historyOrigin: origin });
    showScreen('history');
  }, [patch, showScreen]);
  // Real browser back (when there's an in-app entry to return to) instead
  // of jumping straight to `name` — lets a "← Back" button and the
  // browser's own back button land you on exactly the same place, since
  // they now go through the same popstate path. `name` is only used as a
  // fallback for a page that was deep-linked straight into a detail screen,
  // where there's nothing in our own history to pop back through.
  const goBack = useCallback((name: ScreenName) => {
    if (currentHistoryDepth() > 0) window.history.back();
    else {
      const previous = stateRef.current;
      const viewingUserId = previous.activeScreen === 'diary' && name === 'friend' ? previous.diaryUserId : undefined;
      patch({ activeScreen: name, navAction: 'pop', ...(viewingUserId ? { viewingUserId } : {}) });
      replaceScreenHistory({ activeScreen: name, ...(name === 'rate' ? { currentAlbumId: previous.currentAlbumId } : {}), ...(viewingUserId ? { viewingUserId } : {}) });
    }
  }, [patch]);
  // The album detail keeps the historical rate URL for existing links;
  // opening the full-screen score composer is a separate navigation action.
  const openAlbum = useCallback((id: string) => {
    setState((s) => {
      const existing = myRatings.find((r) => r.albumId === id);
      return {
        ...s,
        currentAlbumId: id,
        ratingValue: existing ? existing.stars : 0,
        ratingDraftText: existing ? existing.review || '' : '',
        activeScreen: 'rate',
        navAction: 'push',
      };
    });
    pushScreenHistory({ activeScreen: 'rate', currentAlbumId: id });
  }, [myRatings]);

  // A full-screen editor has a real history entry, but uses the same album draft.
  const openAlbumRating = useCallback((id: string) => {
    if (stateRef.current.activeScreen === 'albumRating' && stateRef.current.currentAlbumId === id) return;
    patch({ activeScreen: 'albumRating', currentAlbumId: id, navAction: 'push' });
    pushScreenHistory({ activeScreen: 'albumRating', currentAlbumId: id });
  }, [patch]);

  const openDiary = useCallback(() => showScreen('profile'), [showScreen]);

  const openSwap = useCallback((friendId: string, swapId = '') => {
    patch({ activeScreen: 'swap', swapFriendId: friendId, currentSwapId: swapId, diaryAlbumId: '', diaryUserId: '', navAction: 'push' });
    pushScreenHistory({ activeScreen: 'swap', swapFriendId: friendId, currentSwapId: swapId });
  }, [patch]);

  const viewFriend = useCallback((id: string) => {
    patch({ viewingUserId: id, activeScreen: 'friend', navAction: 'push' });
    pushScreenHistory({ activeScreen: 'friend', viewingUserId: id });
  }, [patch]);
  const openConcerts = useCallback((name: string, id: string | null) => {
    patch({ viewingConcerts: { name, id }, activeScreen: 'concerts', navAction: 'push' });
    pushScreenHistory({ activeScreen: 'concerts', concertsName: name, concertsArtistId: id ?? undefined });
  }, [patch]);
  const openFestival = useCallback((eventId: string) => {
    if (!eventId || eventId.length > 200) return;
    if (stateRef.current.activeScreen === 'festival' && stateRef.current.viewingFestival === eventId) return;
    patch({ viewingFestival: eventId, activeScreen: 'festival', navAction: 'push' });
    pushScreenHistory({ activeScreen: 'festival', festivalId: eventId });
  }, [patch]);
  const viewGroup = useCallback((id: string) => {
    patch({ viewingGroupId: id, activeScreen: 'group', navAction: 'push' });
    pushScreenHistory({ activeScreen: 'group', viewingGroupId: id });
  }, [patch]);
  const openRecap = useCallback((userId: string, period?: RecapPeriod) => {
    const origin = stateRef.current.activeScreen;
    const periodPatch = period ? recapWindow(period) : {};
    setState((s) => ({ ...s, ...periodPatch, recapViewUserId: userId, recapOrigin: origin, activeScreen: 'recap', navAction: 'push' }));
    pushScreenHistory({ activeScreen: 'recap', recapViewUserId: userId, recapOrigin: origin, recapPeriod: period });
  }, []);
  const closeRecap = useCallback(() => {
    if (currentHistoryDepth() > 0) { window.history.back(); return; }
    replaceScreenHistory({ activeScreen: stateRef.current.recapOrigin || 'catalog' });
    setState((s) => ({ ...s, activeScreen: s.recapOrigin || 'catalog', navAction: 'pop' }));
  }, []);

  const setSearchQuery = useCallback((q: string) => patch({ searchQuery: q }), [patch]);
  const setActiveGenre = useCallback((g: string) => patch({ activeGenre: g }), [patch]);
  const setSortBy = useCallback((sVal: SortBy) => patch({ sortBy: sVal }), [patch]);
  const setHistoryQuery = useCallback((q: string) => patch({ historyQuery: q }), [patch]);
  const setRecapPeriod = useCallback((p: RecapPeriod) => patch(recapWindow(p)), [patch]);
  const setRecapSeasonKey = useCallback((key: string | null) => patch({ recapSeasonKey: key }), [patch]);
  const setRecapOffset = useCallback((o: number) => patch({ recapOffset: o }), [patch]);
  const setRatingValue = useCallback((v: number) => patch({ ratingValue: v }), [patch]);

  // The slider and the review follow the album on screen however it was
  // opened — a link, a reload, back/forward used to keep "–" (or the
  // previous album's score) — and pick up the saved score once the ratings
  // arrive, unless the person already started on this one.
  const [form, setForm] = useState({ id: state.currentAlbumId, ratings: myRatings, owner: me?.id });
  if (form.id !== state.currentAlbumId || form.ratings !== myRatings || form.owner !== me?.id) {
    setForm({ id: state.currentAlbumId, ratings: myRatings, owner: me?.id });
    const existing = myRatings.find(r => r.albumId === state.currentAlbumId);
    if (form.id !== state.currentAlbumId || form.owner !== me?.id || (existing && state.ratingValue === 0 && !state.ratingDraftText)) {
      setState(s => ({ ...s, ratingValue: existing?.stars ?? 0, ratingDraftText: existing?.review ?? '' }));
    }
  }
  const setRatingDraftText = useCallback((t: string) => patch({ ratingDraftText: t }), [patch]);

  const ensureRecap = useCallback((userId: string, period: RecapPeriod, seasonKey?: string | null, offset = 0) => {
    const targetId = userId === 'me' ? me?.id : userId;
    if (!targetId) return;
    const key = `${targetId}:${period}${seasonKey ? ':' + seasonKey : offset ? ':' + offset : ''}`;
    const dayQS = period === 'day' ? `&day=${listeningDayLabel()}` : '';
    const requestKey = key + dayQS;
    if (requestedRecapKeys.current.has(requestKey)) return;
    requestedRecapKeys.current.add(requestKey);
    const homeWeek = targetId === me?.id && period === 'week' && !offset;
    const unavailable = () => {
      requestedRecapKeys.current.delete(requestKey);
      if (homeWeek) setWeekUnavailable(true);
    };
    const seasonQS = seasonKey ? `&season=${encodeURIComponent(seasonKey)}` : offset ? `&offset=${offset}` : '';
    // Weeks follow the *viewer's* week-start setting, so a friend's recap
    // chips line up with your own.
    // The week is named by its start date too, so last week's stored copy
    // (lib/cachedJson) is never shown as this week's; tz = this device's
    // clock, which decides when a day, week and month turn over.
    const weekQS = period === 'week'
      ? `&weekStart=${me?.weekStart ?? 'mon'}&wk=${completedWeekRange(offset, me?.weekStart ?? 'mon').start.toISOString().slice(0, 10)}`
      : '';
    const url = `/api/recap?period=${period}&userId=${targetId}${seasonQS}${weekQS}${dayQS}&tz=${new Date().getTimezoneOffset()}`;
    // The stored copy shows at once; the request below refreshes it.
    const account = ownerVersion();
    const epoch = recapVersion.current;
    const current = () => account === ownerVersion() && epoch === recapVersion.current;
    const stored = targetId === me?.id ? peekJson<RecapData>(url) : null;
    if (stored) setRecapCache((s) => ({ ...s, [key]: stored }));
    fetch(url, { signal: AbortSignal.timeout(20000) })
      .then((res) => {
        if (!current()) return null;
        // A friend's recap is just another view into their listening data
        // (same friends-only boundary as their profile) — vRecap() in the
        // prototype has a dedicated locked state for this, not an endless
        // spinner.
        if (res.status === 403) { setRecapLocked((s) => ({ ...s, [key]: true })); return null; }
        return res.ok ? res.json() : null;
      })
      .then((data: RecapData | null) => {
        if (!current()) return;
        if (data) { storeJson(url, data); setRecapCache((s) => ({ ...s, [key]: data })); }
        else unavailable();
      })
      .catch(() => { if (current()) unavailable(); });
  }, [me]);

  // Queue writes are create-only. A confirmed receipt can advance immediately;
  // reconcile the slower shared shelves after a short pause in scoring.
  const queueRatingRefresh = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (queueRatingRefresh.current) clearTimeout(queueRatingRefresh.current); }, []);
  // Publishing leaves navigation to the calling screen. Score and review visibility are separate.
  const publishRating = useCallback(async (albumId: string, stars: number, review: string, tags: string[] = [], reviewVisibility: 'public' | 'friends' = 'public', publishLegacy = false, queueOnly = false) => {
    const account = ownerVersion();
    if (ratingsStatus !== 'ready') return false;
    const isEditing = myRatings.some((r) => r.albumId === albumId);
    const res = await fetch('/api/ratings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ albumId, stars, review, tags, reviewVisibility, publishLegacy, queueOnly }),
    }).catch(() => null);
    if (account !== ownerVersion()) return false;
    if (!res?.ok) {
      if (queueOnly && res?.status === 409) void refreshMyRatings();
      // The full-screen editor already renders the failure beside its save action.
      if (stateRef.current.activeScreen !== 'albumRating') showToast(t('toast.ratingSaveFailed'));
      return false;
    }
    const reconcile = async () => {
      if(account !== ownerVersion()) return;
      for (const prefix of ['/api/reviews/', '/api/albums/', '/api/artist/', '/api/stats', '/api/recap', '/api/feed', '/api/recommendations']) invalidateJson(prefix);
      await Promise.all([refreshMyRatings(), refreshAlbumRatings(), refreshMe()]);
    };
    if (queueOnly && !isEditing && !review && tags.length === 0) {
      // The POST was accepted; do not make the user wait for three unrelated
      // reads before showing the next album. Supersede an old ratings fetch.
      ratingsRequest.current++;
      setMyRatings(prev => prev.some(r => r.albumId === albumId) ? prev : [...prev, {albumId, stars, review:null, tags:[], createdAt:new Date().toISOString(), isPrivate:false, reviewVisibility:'public', previousStars:null}]);
      if(queueRatingRefresh.current) clearTimeout(queueRatingRefresh.current);
      queueRatingRefresh.current = setTimeout(() => { void reconcile(); }, 650);
    } else await reconcile();
    if (account !== ownerVersion()) return false;
    setReviewsVersion((v) => v + 1);
    showToast(isEditing ? t('toast.ratingUpdated') : t('toast.published'));
    return true;
  }, [ratingsStatus, myRatings, refreshMyRatings, refreshAlbumRatings, refreshMe, showToast, t]);

  // Redesign fix (item 20): the sign-up modal already enforces name length
  // (2-24) and surfaces server errors — the profile screen's own inline
  // name/handle fields didn't, so a too-short name or a taken handle just
  // silently reverted on refreshMe() with no explanation. Returns whether
  // the save stuck, so the caller can put the field back the way it was.
  const updateProfileName = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      showToast(t('profile.nameLengthError'));
      return false;
    }
    const res = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: trimmed }) });
    if (!res.ok) { showToast(t('profile.nameSaveFailed')); return false; }
    invalidateJson('/api/users/');
    await refreshMe();
    showToast(t('profile.nameSaved'));
    return true;
  }, [refreshMe, showToast, t]);

  const updateProfileHandle = useCallback(async (handle: string) => {
    const trimmed = handle.trim().replace(/^@/, '');
    if (trimmed.length < 3 || trimmed.length > 20) {
      showToast(t('profile.handleLengthError'));
      return false;
    }
    const res = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle: trimmed }) });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      showToast(data?.error === 'handle_taken' ? t('profile.handleTaken') : t('profile.handleSaveFailed'));
      return false;
    }
    invalidateJson('/api/users/');
    await refreshMe();
    showToast(t('profile.handleSaved'));
    return true;
  }, [refreshMe, showToast, t]);

  const updateAvatar = useCallback(async (dataUrl: string) => {
    const response = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ avatarUrl: dataUrl }) }).catch(() => null);
    if (!response?.ok) return false;
    invalidateJson('/api/users/');
    await refreshMe();
    return true;
  }, [refreshMe]);

  const updateBanner = useCallback(async (dataUrl: string) => {
    await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bannerUrl: dataUrl }) });
    invalidateJson('/api/users/');
    await refreshMe();
  }, [refreshMe]);

  const updateLanguage = useCallback(async (language: Language) => {
    patch({ language });
    setMe((prev) => (prev ? { ...prev, language } : prev));
    await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language }) });
  }, [patch]);

  const updateRegion = useCallback(async (region: string | null) => {
    setMe((prev) => (prev ? { ...prev, region } : prev));
    await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ region }) });
  }, []);

  // "Detect from my streaming account": turning it on switches the region
  // to the detected country right away (the server does the same).
  const updateRegionAuto = useCallback(async (regionAuto: boolean) => {
    setMe((prev) => (prev ? { ...prev, regionAuto, region: regionAuto && prev.detectedRegion ? prev.detectedRegion : prev.region } : prev));
    const res = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ regionAuto }) });
    if (!res.ok) { setMe((prev) => (prev ? { ...prev, regionAuto: !regionAuto } : prev)); showToast(t('settings.regionAutoFailed')); return; }
    // Turning it on may have just asked Spotify for the country.
    if (regionAuto) await refreshMe();
  }, [showToast, t, refreshMe]);

  const updateOpenProfile = useCallback(async (isOpenProfile: boolean) => {
    setMe((prev) => (prev ? { ...prev, isOpenProfile } : prev));
    const result = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isOpenProfile }) });
    if (result.ok) invalidateJson('/api/users/');
  }, []);

  const updateAppearance = useCallback(async (updates: Partial<{
    design: Design; mode: Mode; tickerEnabled: boolean; motionEnabled: boolean;
    timeFormat: TimeFormat; weekStart: WeekStart;
  }>) => {
    setMe((prev) => (prev ? { ...prev, ...updates } : prev));
    const result = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updates) });
    if (result.ok) invalidateJson('/api/users/');
  }, []);

  const updatePrivacy = useCallback(async (updates: Partial<{
    ratingsVisible: boolean; shareLive: boolean; publicReviews: boolean; discoverable: boolean;
    notifyReleasesMine: boolean; notifyReleasesPopular: boolean;
  }>) => {
    setMe((prev) => (prev ? { ...prev, ...updates } : prev));
    const result = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updates) });
    if (result.ok) invalidateJson('/api/users/');
  }, []);

  // Profile top 4 by hand (null = automatic). True when it was saved.
  const updatePinnedAlbums = useCallback(async (ids: string[] | null): Promise<boolean> => {
    let before: string[] | null = null;
    setMe((m) => { before = m?.pinnedAlbums ?? null; return m ? { ...m, pinnedAlbums: ids && ids.length ? ids.slice(0, 4) : null } : m; });
    const res = await fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pinnedAlbums: ids }) }).catch(() => null);
    // Not saved: back to what was there.
    if (!res?.ok) setMe((m) => (m ? { ...m, pinnedAlbums: before } : m));
    return !!res?.ok;
  }, []);

  const refreshAudienceViews = useCallback(() => {
    for (const prefix of ['/api/reviews','/api/albums/','/api/artist/','/api/shelf','/api/users/','/api/groups','/api/feed','/api/match','/api/recap','/api/social']) invalidateJson(prefix);
    setFeed(null);
    setReviewsVersion(v => v + 1);
    recapVersion.current++;
    requestedRecapKeys.current.clear();
    setRecapCache({});
    setRecapLocked({});
    window.dispatchEvent(new Event('hmo:retry-feed'));
  }, []);
  const addFriend = useCallback(async (handle: string) => {
    const res = await fetch('/api/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.error === 'already_friends') showToast(t('toast.friendAlreadyAdded'));
      else if (data.error === 'not_found') showToast(t('toast.friendNotFound'));
      else showToast(t('toast.friendAddFailed'));
      return;
    }
    if (data.status === 'accepted') {
      refreshAudienceViews();
      await refreshMe();
      showToast(t('toast.friendAdded'));
    } else {
      await refreshFriendRequests();
      showToast(t('toast.friendRequestSent'));
    }
  }, [refreshMe, refreshFriendRequests, showToast, t, refreshAudienceViews]);

  const respondToFriendRequest = useCallback(async (requestId: number, action: 'accept' | 'decline' | 'cancel') => {
    const res = await fetch('/api/friends/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, action }),
    });
    if (!res.ok) {
      showToast(t('toast.friendRequestFailed'));
      return;
    }
    if (action === 'accept') refreshAudienceViews();
    await Promise.all([refreshFriendRequests(), action === 'accept' ? refreshMe() : Promise.resolve()]);
    showToast(action === 'accept' ? t('toast.friendAdded') : action === 'cancel' ? t('toast.friendRequestCancelled') : t('toast.friendRequestDeclined'));
  }, [refreshFriendRequests, refreshMe, showToast, t, refreshAudienceViews]);

  // Returns whether it worked so the caller can keep its confirm UI open on
  // failure; toasts either way.
  const markNotificationsRead = useCallback(async () => {
    setNotifications((n) => ({ items: n.items.map((i) => ({ ...i, read: true })), unread: 0 }));
    await fetch('/api/notifications/read', { method: 'POST' }).catch(() => {});
  }, []);

  // Both return whether it was delivered and toast either way; a 429 means
  // the cooldown (one hi per friend per hour, one recap share per day).
  const sendHi = useCallback(async (friendId: string) => {
    const res = await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'hi', to: friendId }) });
    showToast(t(res.ok ? 'notify.hiSent' : res.status === 429 ? 'notify.hiTooSoon' : 'notify.failed'));
    return res.ok;
  }, [showToast, t]);

  const shareRecapWithFriends = useCallback(async (period: RecapPeriod, offset: number) => {
    const res = await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'recap', period, offset }) });
    if (!res.ok) { showToast(t(res.status === 429 ? 'notify.recapTooSoon' : 'notify.failed')); return false; }
    const { sent } = await res.json();
    showToast(sent ? t('notify.recapSent', { count: sent }) : t('notify.noFriends'));
    return sent > 0;
  }, [showToast, t]);

  const removeFriend = useCallback(async (friendId: string) => {
    const res = await fetch('/api/friends', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ friendId }) });
    if (!res.ok) { showToast(t('toast.friendRemoveFailed')); return false; }
    refreshAudienceViews();
    await Promise.all([refreshMe(), refreshFriendRequests()]);
    showToast(t('toast.friendRemoved'));
    return true;
  }, [refreshFriendRequests, refreshMe, showToast, t, refreshAudienceViews]);

  const syncSpotify = useCallback(async () => {
    const res = await fetch('/api/sync', { method: 'POST' });
    if (!res.ok) {
      showToast(t('toast.syncFailed'));
      return;
    }
    const { imported } = await res.json();
    showToast(imported > 0 ? t('toast.syncedTracks', { count: imported }) : t('toast.syncNoNew'));
    invalidateJson('/api/stats');
    invalidateJson('/api/recap');
    recapVersion.current++;
    requestedRecapKeys.current.clear();
    setRecapCache({});
  }, [showToast, t]);

  const onSpotifyConnected = useCallback(async () => {
    invalidateJson('/api/stats');
    invalidateJson('/api/recap');
    recapVersion.current++;
    requestedRecapKeys.current.clear();
    setRecapCache({});
    await refreshMe();
  }, [refreshMe]);

  const importStreamingHistory = useCallback(async (files: File[]) => {
    const form = new FormData();
    for (const f of files) form.append('files', f);
    const res = await fetch('/api/spotify/import', { method: 'POST', body: form });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.error === 'file_too_large') showToast(t('toast.importFileTooLarge', { file: data.file || '' }));
      else if (data.error === 'too_many_files') showToast(t('toast.importTooManyFiles'));
      else showToast(t('toast.importFailed'));
      return null;
    }
    const result = await res.json();
    invalidateJson('/api/stats');
    invalidateJson('/api/recap');
    recapVersion.current++;
    requestedRecapKeys.current.clear();
    setRecapCache({});
    await refreshMe();
    showToast(result.imported > 0 ? t('toast.importedTracks', { count: result.imported }) : t('toast.importNoNew'));
    return result;
  }, [showToast, t, refreshMe]);

  // `id` is what the rest of the app looks the album up by (a catalog slug
  // like "ok-computer", or a raw Spotify id for anything sourced live).
  // `spotifyId` is what to actually fetch — for catalog albums that's a
  // different value than `id`; for everything else they're the same.
  //
  // Requests are gathered for a moment and sent together (a wall of covers
  // is one request, not one per album), and every album that came back is
  // kept in the browser (lib/albumStore) for the next visit.
  const albumQueue = useRef<Map<string, string>>(new Map());
  const albumQueueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const albumRetries = useRef<Map<string, number>>(new Map());
  const flushAlbumRef = useRef<() => void>(() => {});
  const flushAlbumQueue = useCallback(() => {
    albumQueueTimer.current = null;
    const batch = [...albumQueue.current.entries()];
    albumQueue.current.clear();
    for (let i = 0; i < batch.length; i += 60) {
      const part = batch.slice(i, i + 60);
      fetch('/api/spotify/albums', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: part.map(([, target]) => target) }) })
        .then((res) => (res.ok ? res.json() : null))
        .then((d: { albums?: Record<string, AlbumDetail | null>; pending?: string[] } | null) => {
          const got: Record<string, Album> = {};
          const failed: string[] = [];
          const pending = new Set(d?.pending || []);
          for (const [id, target] of part) {
            const detail = d?.albums?.[target];
            // Still loading on the server (the known albums came back
            // without waiting for it): asked again shortly, a few times.
            const tries = albumRetries.current.get(id) ?? 0;
            if (!detail && pending.has(target) && tries < 4) {
              albumRetries.current.set(id, tries + 1);
              albumQueue.current.set(id, target);
              if (!albumQueueTimer.current) albumQueueTimer.current = setTimeout(() => flushAlbumRef.current(), 800);
              continue;
            }
            albumRetries.current.delete(id);
            requestedAlbumIds.current.delete(id);
            if (detail) got[id] = albumDetailToAlbum(detail, id);
            else failed.push(id);
          }
          if (Object.keys(got).length) {
            setFetchedAlbums((s) => ({ ...s, ...got }));
            setFailedAlbumIds((s) => { if (!Object.keys(got).some((id) => id in s)) return s; const n = { ...s }; for (const id of Object.keys(got)) delete n[id]; return n; });
            for (const id of Object.keys(got)) knownAlbumIds.current.add(id);
            storeAlbums(got);
          }
          if (failed.length) setFailedAlbumIds((s) => ({ ...s, ...Object.fromEntries(failed.map((id) => [id, true as const])) }));
        })
        .catch(() => {
          for (const [id] of part) requestedAlbumIds.current.delete(id);
          setFailedAlbumIds((s) => ({ ...s, ...Object.fromEntries(part.map(([id]) => [id, true as const])) }));
        });
    }
  }, []);

  useEffect(() => { flushAlbumRef.current = flushAlbumQueue; }, [flushAlbumQueue]);

  const ensureLiveAlbum = useCallback((id: string, spotifyId?: string) => {
    if (!id || requestedAlbumIds.current.has(id) || knownAlbumIds.current.has(id)) return;
    setFailedAlbumIds(s => { if (!s[id]) return s; const next = { ...s }; delete next[id]; return next; });
    // A catalog slug is fetched by its Spotify id (callers often pass only
    // the slug); anything else that isn't a Spotify id can't be fetched.
    const target = spotifyId || ALBUMS.find((x) => x.id === id)?.spotifyId || id;
    if (!/^[0-9A-Za-z]{22}$/.test(target)) { setFailedAlbumIds((s) => (id in s ? s : { ...s, [id]: true })); return; }
    requestedAlbumIds.current.add(id);
    albumQueue.current.set(id, target);
    if (!albumQueueTimer.current) albumQueueTimer.current = setTimeout(flushAlbumQueue, 30);
  }, [flushAlbumQueue]);

  // `fromHistory` is set only when the popstate handler below is replaying
  // a browser back/forward into an artist page — the fetch still needs to
  // happen (artist detail isn't cached in history.state), but it mustn't
  // push *another* entry on top of the one the user just navigated to.
  // The caller passes the artist's name when it has one, so the page header
  // (and the URL, for reloads) shows it even if Spotify then fails.
  const openSpotifyArtist = useCallback(async (id: string, knownName?: string, fromHistory = false, club = false) => {
    setState((s) => ({
      ...s,
      viewingFanClub: club ? { id, name: knownName ?? '' } : null,
      currentArtist: { id, name: knownName || (s.currentArtist?.id === id ? s.currentArtist.name : ''), source: 'spotify', albums: null, loading: true, error: null },
      activeScreen: 'artist',
      navAction: 'push',
    }));
    if (!fromHistory) pushScreenHistory({ activeScreen: 'artist', artistId: id, artistName: knownName || '', artistSource: 'spotify', fanClubId: club ? id : undefined });
    // The last copy of this artist's page (kept in the browser) shows at
    // once; the request below refreshes it.
    type ArtistData = { name: string; photo?: string | null; genres?: string[]; fans?: number | null; releasedAlbums?: SpotifyArtistAlbum[]; upcomingAlbums?: SpotifyArtistAlbum[]; limited?: boolean };
    const storeKey = `/api/spotify/artist/${id}`;
    const apply = (data: ArtistData) => setState((s) => ({
      ...s,
      currentArtist: s.currentArtist && s.currentArtist.id === id
        ? {
          ...s.currentArtist,
          name: data.name,
          photo: data.photo,
          genres: data.genres,
          fans: data.fans,
          releasedAlbums: data.releasedAlbums,
          upcomingAlbums: data.upcomingAlbums,
          loading: false,
          error: null,
        }
        : s.currentArtist,
    }));
    const account = ownerVersion();
    const requestId = account + ':' + id;
    const stored = peekJson<ArtistData>(storeKey);
    if (stored) apply(stored);
    // A copy under a minute old needs no request at all.
    if (stored && (jsonAge(storeKey) ?? Infinity) < 60_000) {
      replaceScreenHistory({ activeScreen: 'artist', artistId: id, artistName: stored.name, artistSource: 'spotify', fanClubId: club ? id : undefined });
      return;
    }
    try {
      // The same artist asked for again while its request is out (restoring
      // from the URL can call this several times) shares that request.
      let req = artistRequests.get(requestId);
      if (!req) {
        req = fetch(`${storeKey}${knownName ? `?name=${encodeURIComponent(knownName)}` : ''}`)
          .then(async (res) => {
            if (!res.ok) throw new Error(res.status === 503 ? 'rate_limited' : String(res.status));
            return await res.json() as ArtistData;
          })
          .finally(() => { artistRequests.delete(requestId); });
        artistRequests.set(requestId, req);
      }
      const data = await req as ArtistData;
      if (account !== ownerVersion()) return;
      // A partial page (Spotify busy) doesn't replace a full copy.
      if (!(data.limited && stored)) apply(data);
      if (!data.limited) storeJson(storeKey, data);
      if (stateRef.current.activeScreen === 'artist' && stateRef.current.currentArtist?.id === id) replaceScreenHistory({ activeScreen: 'artist', artistId: id, artistName: data.name, artistSource: 'spotify', fanClubId: club ? id : undefined });
    } catch (err) {
      if (account !== ownerVersion() || stored) return;
      const message = err instanceof Error && err.message === 'rate_limited' ? t('artist.rateLimited') : t('artist.loadError');
      setState((s) => ({
        ...s,
        currentArtist: s.currentArtist && s.currentArtist.id === id
          ? { ...s.currentArtist, loading: false, error: message }
          : s.currentArtist,
      }));
    }
  }, [t]);

  const openFanClub = useCallback((id: string, name: string) => {
    void openSpotifyArtist(id, name, false, true);
  }, [openSpotifyArtist]);

  const openArtist = useCallback(async (mbid: string, name: string, fromHistory = false) => {
    setState((s) => ({
      ...s,
      currentArtist: { id: mbid, name, source: 'musicbrainz', albums: null, loading: true, error: null },
      activeScreen: 'artist',
      navAction: 'push',
    }));
    if (!fromHistory) pushScreenHistory({ activeScreen: 'artist', artistId: mbid, artistName: name, artistSource: 'musicbrainz' });
    try {
      const { fetchArtistReleaseGroups } = await import('./musicbrainz');
      const releaseGroups = await fetchArtistReleaseGroups(mbid);
      setState((s) => ({
        ...s,
        currentArtist: s.currentArtist && s.currentArtist.id === mbid
          ? { ...s.currentArtist, albums: releaseGroups, loading: false }
          : s.currentArtist,
      }));
    } catch {
      const isFileProtocol = typeof location !== 'undefined' && location.protocol === 'file:';
      const message = isFileProtocol ? t('artist.fileProtocolError') : t('artist.loadError');
      setState((s) => ({
        ...s,
        currentArtist: s.currentArtist && s.currentArtist.id === mbid
          ? { ...s.currentArtist, loading: false, error: message }
          : s.currentArtist,
      }));
    }
  }, [t]);

  const historyReady = useRef(false);
  // Makes the browser's own back/forward buttons work everywhere: restores
  // whatever ScreenSnapshot a push/replace call earlier attached to that
  // history entry. Also handles landing directly on a screen's URL (a
  // shared link, or refreshing the page) by parsing the query string the
  // same way, since there's no history.state yet in that case.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const restore = (snap: ScreenSnapshot | null) => {
      // `snap` can be a truthy object with none of our fields — Next.js's
      // own router patches history.state with its own internal tracking
      // data, and the very first entry (from before this app ever touched
      // history) only has that, not a ScreenSnapshot.
      if (!snap?.activeScreen) { setState((s) => ({ ...s, activeScreen: 'catalog', diaryAlbumId: '', diaryUserId: '', currentSwapId: '', swapFriendId: '', navAction: 'pop' })); return; }
      if (snap.activeScreen === 'diary' || snap.activeScreen === 'later') {
        replaceScreenHistory({ activeScreen: 'profile' });
        setState(s => ({ ...s, activeScreen: 'profile', diaryAlbumId: '', diaryUserId: '', navAction: 'pop' }));
        return;
      }
      if (snap.activeScreen === 'fanclub' && snap.fanClubId) {
        replaceScreenHistory({ activeScreen: 'artist', artistId: snap.fanClubId, artistName: snap.fanClubName, artistSource: 'spotify', fanClubId: snap.fanClubId });
        openSpotifyArtist(snap.fanClubId, snap.fanClubName, true, true);
        return;
      }
      if (snap.activeScreen === 'artist' && snap.artistId) {
        if (snap.artistSource === 'musicbrainz') openArtist(snap.artistId, snap.artistName || '', true);
        else openSpotifyArtist(snap.artistId, snap.artistName, true, !!snap.fanClubId);
        return;
      }
      setState((s) => ({
        ...s,
        activeScreen: snap.activeScreen,
        diaryAlbumId: '',
        diaryUserId: '',
        currentSwapId: snap.activeScreen === 'swap' ? snap.currentSwapId ?? '' : '',
        swapFriendId: snap.activeScreen === 'swap' ? snap.swapFriendId ?? '' : '',
        currentAlbumId: snap.currentAlbumId ?? s.currentAlbumId,
        viewingUserId: snap.viewingUserId ?? s.viewingUserId,
        viewingGroupId: snap.viewingGroupId ?? s.viewingGroupId,
        viewingFanClub: snap.fanClubId ? { id: snap.fanClubId, name: snap.fanClubName || '' } : s.viewingFanClub,
        viewingFestival: snap.activeScreen === 'festival' ? snap.festivalId ?? null : s.viewingFestival,
        viewingConcerts: snap.concertsName ? { name: snap.concertsName, id: snap.concertsArtistId ?? null } : s.viewingConcerts,
        recapViewUserId: snap.recapViewUserId ?? s.recapViewUserId,
        ...(snap.recapPeriod ? recapWindow(snap.recapPeriod) : {}),
        recapOrigin: snap.recapOrigin ?? s.recapOrigin,
        navAction: 'pop',
      }));
    };

    const onPopState = (e: PopStateEvent) => restore(e.state as ScreenSnapshot | null);
    window.addEventListener('popstate', onPopState);

    if (historyReady.current) return () => window.removeEventListener('popstate', onPopState);
    historyReady.current = true;
    // Next.js's own router already populates history.state with its own
    // internal tracking object before this effect ever runs (even on a
    // fresh load), so checking for the absence of history.state entirely
    // never actually triggers — check for the absence of *our* field.
    if (!(window.history.state as ScreenSnapshot | null)?.activeScreen) {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get('screen') as ScreenName | null;
      const screen = requested === 'diary' || requested === 'later' ? 'profile' : requested;
      if (screen && ALL_SCREENS.has(screen)) {
        const id = params.get('id') ?? undefined;
        // The id belongs to the linked screen only: every screen stays
        // mounted, so handing it to all of them had the group screen ask for
        // a group with a user's id, the recap ask for a "user" with a
        // group's id, and so on (404/403s on every deep link).
        const only = (s: ScreenName) => (screen === s ? id : undefined);
        const snap: ScreenSnapshot = {
          activeScreen: screen,
          hmoDepth: 0,
          currentAlbumId: only('rate') ?? only('albumRating'),
          diaryAlbumId: '',
          diaryUserId: '',
          currentSwapId: only('swap'),
          swapFriendId: screen === 'swap' ? params.get('friend') ?? '' : '',
          viewingUserId: only('friend'),
          viewingGroupId: only('group'),
          fanClubId: only('fanclub') ?? (screen === 'artist' && params.get('tab') === 'club' ? id : undefined),
          fanClubName: screen === 'fanclub' ? params.get('name') ?? undefined : undefined,
          concertsName: screen === 'concerts' ? params.get('name') ?? undefined : undefined,
          concertsArtistId: only('concerts'),
          festivalId: only('festival'),
          recapViewUserId: only('recap'),
          artistId: only('artist'),
          artistName: params.get('name') ?? undefined,
          artistSource: (params.get('source') as 'spotify' | 'musicbrainz' | null) ?? undefined,
        };
        const period = params.get('period');
        if (screen === 'recap' && (period === 'day' || period === 'week' || period === 'month' || period === 'season' || period === 'year')) {
          snap.recapPeriod = period;
        }
        // On the first effect the router can still be installing its history
        // wrappers. Keep its entry state so Back can restore without a reload.
        window.history.replaceState({ ...window.history.state, ...snap }, '', requested !== screen ? urlForSnapshot(snap) : window.location.href);
        restore(snap);
      } else {
        // No deep link — seed this very first entry with a real snapshot
        // too, so going back to it later restores 'catalog' the normal way
        // instead of relying on the no-activeScreen fallback above.
        const snap: ScreenSnapshot = { activeScreen: 'catalog', hmoDepth: 0 };
        window.history.replaceState({ ...window.history.state, ...snap }, '', window.location.href);
      }
    } else {
      // Browsers preserve history.state across reloads: restore its entity
      // fields too, rather than leaving a deep-linked reload on Home.
      restore(window.history.state as ScreenSnapshot);
    }

    return () => window.removeEventListener('popstate', onPopState);
  }, [openArtist, openSpotifyArtist]);

  const liveAlbums = useMemo(() => {
    const map: Record<string, Album> = {};
    for (const [id, a] of Object.entries(fetchedAlbums)) map[id] = a;
    return map;
  }, [fetchedAlbums]);

  // Keep the command set stable across unrelated view changes. Memoize the
  // provider with its children so consumers and descendants update together.
  const actions = useMemo(() => ({
    setFeed, toggleLoved, refreshLater, toggleLaterAlbum, toggleLaterTrack, removeLaterItem, removeAllLater,
    showScreen, viewHistory, goBack, openAlbum, openAlbumRating, openDiary, openSwap, viewFriend, viewGroup, openFanClub,
    openConcerts, openFestival, openRecap, closeRecap, setSearchQuery, setActiveGenre, setSortBy, setHistoryQuery,
    setRecapPeriod, setRecapSeasonKey, setRecapOffset, setRatingValue, setRatingDraftText, retryRatings, publishRating,
    ensureRecap, registerWithPassword, dismissOnboarding, replayOnboarding, loginWithPassword, logout,
    logoutEverywhere, deleteAccount, updateProfileName, updateProfileHandle, updateAvatar, updateBanner,
    updateLanguage, updateRegion, updateRegionAuto, updateOpenProfile, updateAppearance, updatePrivacy,
    updatePinnedAlbums, addFriend, respondToFriendRequest, removeFriend, markNotificationsRead, sendHi,
    shareRecapWithFriends, syncSpotify, onSpotifyConnected, importStreamingHistory, openArtist,
    openSpotifyArtist, ensureLiveAlbum, showToast,
  }), [
    toggleLoved, refreshLater, toggleLaterAlbum, toggleLaterTrack, removeLaterItem, removeAllLater, showScreen,
    viewHistory, goBack, openAlbum, openAlbumRating, openDiary, openSwap, viewFriend, viewGroup, openFanClub, openConcerts, openFestival,
    openRecap, closeRecap, setSearchQuery, setActiveGenre, setSortBy, setHistoryQuery, setRecapPeriod,
    setRecapSeasonKey, setRecapOffset, setRatingValue, setRatingDraftText, retryRatings, publishRating, ensureRecap,
    registerWithPassword, dismissOnboarding, replayOnboarding, loginWithPassword, logout, logoutEverywhere,
    deleteAccount, updateProfileName, updateProfileHandle, updateAvatar, updateBanner, updateLanguage,
    updateRegion, updateRegionAuto, updateOpenProfile, updateAppearance, updatePrivacy, updatePinnedAlbums,
    addFriend, respondToFriendRequest, removeFriend, markNotificationsRead, sendHi, shareRecapWithFriends,
    syncSpotify, onSpotifyConnected, importStreamingHistory, openArtist, openSpotifyArtist, ensureLiveAlbum,
    showToast,
  ]);
  return useMemo(() => <AppContext.Provider value={{
    ...actions, albums: ALBUMS, language: state.language,
    state, t, me, albumRatings, spotifyCovers, liveAlbums, failedAlbumIds, myRatings, feed, weekUnavailable, feedFailed, setFeedFailed, ratingsStatus, inboxStatus, lovePending, lovedItems,
    laterItems, friendRequests, recapCache, recapLocked, reviewsVersion, notifications,
  }}>{children}</AppContext.Provider>, [
    children, actions, state, t, me, albumRatings, spotifyCovers, liveAlbums, failedAlbumIds, myRatings, feed, weekUnavailable, feedFailed, setFeedFailed, ratingsStatus, inboxStatus, lovePending, lovedItems,
    laterItems, friendRequests, recapCache, recapLocked, reviewsVersion, notifications,
  ]);
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
