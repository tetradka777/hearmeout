import type { YearHighlights } from './yearHighlights';

export type Album = {
  id: string;
  spotifyId?: string;
  title: string;
  artist: string;
  artistId?: string | null;
  year: number;
  genre: string;
  genreBucket: string;
  cover?: string;
  unknown?: boolean;
  listeners?: string;
  tracklist: string[];
  // Per-track length in ms, parallel to tracklist (live Spotify detail only).
  trackDurations?: (number | null)[];
  // Position in a real "most-streamed on Spotify (all-time)" ranking
  // (sourced from kworb.net) — lower is more streamed. Only set on the
  // catalog-expansion batch; used to power "Популярно сейчас" with a real,
  // disclosed ranking instead of Spotify's dev-tier search (which has no
  // trending/charts endpoint available to this app).
  popularRank?: number;
};

// Live aggregate from the `ratings` table (album_ratings view) — replaces
// the prototype's hardcoded Album.rating/ratingsCount.
export type AlbumRatingInfo = { avg: number; count: number };

export type AlbumReview = {
  stars: number;
  review: string;
  user: { name: string; handle: string; avatarUrl: string | null };
};

export type RecapPeriod = 'day' | 'week' | 'month' | 'season' | 'year';

export type SeasonName = 'winter' | 'spring' | 'summer' | 'autumn';
export type SeasonOption = { key: string; year: number; season: SeasonName };

export type RecapArtistRef = { id: string | null; name: string; cover: string | null; plays: number };
export type RecapTrackRef = { title: string; artist: string; albumId: string | null; cover: string | null; plays: number };
export type RecapGenreShare = { genre: string; pct: number };

export type RecapData = {
  annual?: YearHighlights;
  topAlbums?: ReturnType<typeof import("./designMetrics").rankRecapAlbums>;
  topAlbum?: { albumId: string; cover: string | null; plays: number } | null;
  topArtists: RecapArtistRef[];
  topSongs: RecapTrackRef[];
  topGenres: RecapGenreShare[];
  minutes: number;
  listeningMs?: number;
  uniqueArtists: number;
  trackCount: number;
  // Story card (spec 6.12): artists first heard in this window, average of
  // the ratings given in it (null when none), the award labels won in it
  // (i18n key suffixes under "groups."), and the window itself.
  newArtists: number;
  avgScore: number | null;
  awards: string[];
  range: { start: string; end: string | null };
  // Week recaps: minutes on each of the seven days.
  daily?: number[];
};

export type ApiUser = { id: string; name: string; handle: string; avatarUrl: string | null };

export type DiscoverMatchPerson = ApiUser & { score: number; sharedAlbums: number };

export type LovedItemType = 'track' | 'album' | 'artist';
export type LovedItem = { id: number; type: LovedItemType; itemId: string | null; title: string; artist: string | null; cover: string | null; createdAt: string };

// Listen later (redesign spec 13.20): a saved album, or a saved track
// (trackIndex into that album's tracklist — null for an album-level save).
export type LaterItemType = 'album' | 'track';
// remindAt / remindEvery (migration 035): the next reminder and how often it
// repeats (null = once).
export type LaterRepeat = 'day' | 'week' | 'month';
export type LaterItem = { id: number; type: LaterItemType; albumId: string; trackIndex: number | null; title: string; artist: string | null; cover: string | null; createdAt: string; remindAt?: string | null; remindEvery?: LaterRepeat | null };

export type NowPlaying = { title: string; artist: string; cover: string | null; startedAt: string; durationMs: number | null; albumId: string | null };

export type PublicProfile = ApiUser & {
  // True when the viewer isn't the account owner or an accepted friend —
  // every field below is a zeroed/empty stub in that case, not real data.
  locked?: boolean;
  stats: { ratings: number; avg: number; reviews: number };
  genres: { g: string; pct: number }[];
  top4Albums: string[];
  minutesToday: number;
  joinedAt: string;
  nowPlaying: NowPlaying | null;
  // Only populated for the viewer's own profile, or when the viewer is
  // already an accepted friend of this person — lets friends discover
  // mutual connections without exposing a stranger's whole friend graph.
  friends?: ApiUser[];
  // Locked profiles: friends you both have (who you'd know in common).
  mutualFriends?: ApiUser[];
  recentRatings?: RatingRecord[];
  // Friend-only extras (spec 6.4), same visibility as recentRatings:
  // their most recent play however old (the "last played" tile), when the
  // viewer and this person became friends, and the monthly awards they
  // won this month within their own friend circle (label = i18n key
  // suffix under "groups.", e.g. "awardNightOwl").
  lastPlayed?: NowPlaying | null;
  friendsSince?: string | null;
  awards?: { label: string; detail: string }[];
};

export type Me = PublicProfile & {
  profileDetailsStatus?: 'loading' | 'failed';
  connections: { spotify: boolean; appleMusic: boolean; spotifyTester?: boolean };
  playsCount?: number;
  friends: ApiUser[];
  language: import('./i18n').Language;
  region: string | null;
  // "Detect from my streaming account" (migration 023): on by default;
  // detectedRegion is the connected Spotify account country, if known.
  regionAuto: boolean;
  detectedRegion: string | null;
  hasPassword: boolean;
  // Random code for the personal invite link (migration 024); null until
  // the migration runs, and links then fall back to the account id.
  inviteCode: string | null;
  bannerUrl: string | null;
  isOpenProfile: boolean;
  email: string | null;
  // Redesign appearance settings (persisted on the account; see
  // src/lib/palettes.ts for the types and src/lib/AppContext.tsx for the
  // local-cache-then-account persistence pattern).
  design: import('./palettes').Design;
  mode: import('./palettes').Mode;
  palette: import('./palettes').PaletteId;
  tickerEnabled: boolean;
  motionEnabled: boolean;
  timeFormat: import('./palettes').TimeFormat;
  weekStart: import('./palettes').WeekStart;
  // Redesign privacy switches (settings 7.1). isOpenProfile above is
  // "Private profile" (inverted).
  ratingsVisible: boolean;
  shareLive: boolean;
  publicReviews: boolean;
  discoverable: boolean;
  // Settings → Notifications: new releases (migration 028).
  notifyReleasesMine: boolean;
  notifyReleasesPopular: boolean;
  // Profile top 4 picked by hand (migration 031); null = the best scores.
  pinnedAlbums: string[] | null;
  // The account's time zone (getTimezoneOffset minutes; migration 031).
  tzOffset: number | null;
};

export type FriendRequest = { id: number; user: ApiUser; createdAt: string };

// In-app notification (migration 021): a friend's "hi", or a friend
// sharing their recap for a period (payload.period / payload.offset).
export type AppNotification = {
  id: number;
  kind: 'hi' | 'recap' | 'release' | 'comment' | 'reaction' | 'album' | 'later';
  // release (migration 028): albumId is a Spotify album id.
  // later (migration 035): a reminder about a "listen later" item; trackIndex
  // is set for a track.
  payload: { trackIndex?: number | null; period?: RecapPeriod; offset?: number; albumId?: string; artist?: string; title?: string; date?: string; cover?: string | null; popular?: boolean; target?: string; preview?: string; reaction?: string; note?: string };
  createdAt: string;
  read: boolean;
  // null for a release: it comes from the site, not a person.
  actor: ApiUser | null;
};

// Home feed (redesign spec 6.1, 8 "Feed events"). Album/track metadata is
// resolved on the client from the catalog (same convention as ratings.
// album_id everywhere else in this app) — the server only returns ids.
export type FeedFirstPlayEvent = { type: 'first_play'; user: ApiUser; trackTitle: string; artist: string; albumId: string | null; cover: string | null; at: string };
export type FeedRatingEvent = { type: 'rating_review'; user: ApiUser; albumId: string; stars: number; review: string; at: string };
export type FeedSessionEvent = { type: 'session'; plays: number; minutes: number; artists: number; albumId: string | null; cover: string | null; at: string };
export type FeedEvent = FeedFirstPlayEvent | FeedRatingEvent | FeedSessionEvent;
export type FeedDisagreement = { friend: ApiUser; albumId: string; mine: number; theirs: number; at: string };
// Trending in your circle: albums friends rated this week, most raters first.
export type FeedTrending = { albumId: string; count: number; avg: number };
export type FeedRepeatTrack = {
  trackId: string | null; title: string; artist: string;
  albumId: string | null; cover: string | null; plays: number; at: string;
};
export type FeedFriendRepeatTrack = FeedRepeatTrack & { user: ApiUser };
export type FeedResponse = {
  hero: FeedDisagreement | null; events: FeedEvent[]; recentAlbumIds: string[];
  trending?: FeedTrending[];
  // Your day so far: when each of today's plays happened (the client buckets
  // them by its own hour) and the track played most today.
  todayPlays?: string[]; onRepeat?: { title: string; artist: string; plays: number } | null;
  // Two or more observed plays today, ranked by count then latest play.
  // Friends counts stay separate per person and honour share_live.
  repeatedTracks?: FeedRepeatTrack[];
  friendsOnRepeat?: FeedFriendRepeatTrack[];
};

export type RatingRecord = {
  albumId: string;
  stars: number;
  review: string | null;
  tags: string[];
  createdAt: string;
  isPrivate: boolean;
  reviewVisibility?: 'public' | 'friends' | null;
  previousStars: number | null;
};

export type Device = 'mobile' | 'desktop';

export type ScreenName =
  | 'notifications'
  | 'catalog'
  | 'rate'
  | 'albumRating'
  | 'history'
  | 'recap'
  | 'profile'
  | 'editProfile'
  | 'profileSettings'
  | 'artist'
  | 'friend'
  | 'match'
  | 'stats'
  | 'groups'
  | 'group'
  | 'fanclub'
  | 'concerts'
  | 'concertAdd'
  | 'festival'
  | 'discover'
  | 'settings'
  | 'states'
  | 'diary'
  | 'swap'
  | 'later';

// Stats period model (redesign spec 7.5 / Appendix B): only the current and
// previous week/month, and the started seasons of the current calendar
// year, are ever selectable — "winterd" is the spec's December slice of
// winter (shown as its own chip once December starts, distinct from the
// Jan–Feb slice so winter never spans a year boundary the way it does for
// Recap's seasons.ts, which is a deliberately different definition).
export type StatsPeriodType = 'week' | 'month' | 'season';
export type StatsSeasonKey = 'winter' | 'spring' | 'summer' | 'autumn' | 'winterd';
export type StatsSeasonChip = { key: StatsSeasonKey; year: number; label: string; sub: string; current: boolean };

export type StatsCalendarDay = { date: string; minutes: number; tracks: number; topArtist: string | null; future: boolean };

export type StatsData = {
  periodType: StatsPeriodType;
  periodLabel: string;
  periodSub: string;
  comparisonPct: number | null;
  comparisonNote: 'none' | 'first_season' | 'normal';
  hours: number;
  minutes?: number;
  trackCount: number;
  artistCount: number;
  newArtistCount: number;
  avgRating: number;
  topArtists: { name: string; id: string | null; cover: string | null; hours: number; plays: number }[];
  // Every artist played at least twice in the window, most played first
  // (up to 300): for "shared artists" (lib/sharedArtists).
  artistNames?: string[];
  // Top albums by time listened in the window (rev 11 Stats).
  topAlbums?: { albumId: string; title: string; artist: string; cover: string | null; hours: number }[];
  heatmap: number[]; // 24 buckets (hour of day), play counts
  peakHour: number | null;
  genreSplit: { genre: string; pct: number }[];
  bars: { label: string; hours: number; future: boolean }[];
  // albumId: Spotify album id (synced plays); album: its title (also set
  // for imported history, where albumId may be missing). Used for the Listen
  // later bookmark on Stats → Recently played.
  recentPlays: { title: string; artist: string; cover: string | null; playedAt: string; trackId: string | null; albumId: string | null; album: string | null }[];
  calendar: {
    days: StatsCalendarDay[];
    activeDays: number;
    totalDays: number;
    longestStreak: number;
    bestDay: { date: string; minutes: number; tracks: number; topArtist: string | null } | null;
  };
  seasonChips: StatsSeasonChip[];
};

export type GroupSummary = {
  id: string; name: string; memberCount: number; newPlays: number; createdAt: string; members: ApiUser[]; topListener: { user: ApiUser; hours: number } | null;
  // List card (prototype rev 11): the group's best-rated albums lately (for
  // the cover stack), hours together this week, this month's leading vote
  // and the latest ratings.
  coverAlbumIds?: string[]; hoursWeek?: number; leadingVote?: string | null;
  recent?: { user: ApiUser; albumId: string; stars: number; at: string }[];
  // The group's own cover (lib/groupCover), shown blurred behind the card.
  cover?: string | null;
};
export type GroupMember = ApiUser;
export type GroupAward = { label: string; winner: ApiUser | null; detail: string };
export type GroupActivityEvent = {
  type: 'rating' | 'review';
  user: ApiUser;
  albumId: string;
  albumTitle: string;
  albumArtist: string;
  cover: string | null;
  stars: number;
  review: string | null;
  createdAt: string;
};
// "Album of the month" candidates (spec 6.6/8): the group's most-rated
// albums this calendar month, voted on by album id — not by member, which
// is what the original site's migration_008 actually built ("monthly
// member voting"). Replaced to match the spec.
// voters: the members who voted for it (a small private group, so not secret).
export type GroupVoteCandidate = { albumId: string; count: number; voters?: ApiUser[] };
export type GroupVoteState = {
  monthKey: string;
  myVote: string | null;
  candidates: GroupVoteCandidate[];
};

export type GroupLeaderboardPeriod = 'week' | 'month';
export type GroupMemberStats = { userId: string; hoursMonth: number; ratingsMonth: number; streakDays: number; avgScore: number };
export type GroupRecord = { label: string; holder: ApiUser | null; value: string };
export type GroupTopAlbum = { albumId: string; avgScore: number; count: number };
export type GroupTastePair = { a: ApiUser; b: ApiUser; pct: number };
// pairs: every pair's match by user id (the taste matrix).
export type GroupTaste = { avgMatch: number | null; closest: GroupTastePair | null; furthest: GroupTastePair | null; pairs?: { a: string; b: string; pct: number }[] };
// Past-months awards history (spec gap): each past calendar month's winners,
// recomputed on demand from retained listening_events/ratings — see
// GET /api/groups/[id]. monthKey is "YYYY-MM"; the client formats it with
// the viewer's locale, same convention as vote.monthKey.
export type GroupPastAwards = { monthKey: string; awards: GroupAward[] };

export type GroupDetail = {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  members: GroupMember[];
  memberStats: GroupMemberStats[];
  awards: GroupAward[];
  pastAwards: GroupPastAwards[];
  activity: GroupActivityEvent[];
  leaderboard: { user: ApiUser; hours: number }[];
  leaderboardPeriod: GroupLeaderboardPeriod;
  records: GroupRecord[];
  topAlbums: GroupTopAlbum[];
  taste: GroupTaste | null;
  vote: GroupVoteState;
  // The group's own cover (lib/groupCover); null = its best album.
  cover?: string | null;
  // This viewer's own mute state for this group (spec gap) — per
  // group_members row, see migration_018.
  muted: boolean;
};

export type ArtistRelease = {
  id: string;
  title: string;
  'first-release-date'?: string;
};

export type SpotifyArtistAlbum = { id: string; title: string; cover: string | null; releaseDate: string | null; year: number | null };

export type ArtistState = {
  id: string;
  name: string;
  source: 'musicbrainz' | 'spotify';
  loading: boolean;
  error: string | null;
  // musicbrainz-sourced (from the catalog's "open library" search)
  albums: ArtistRelease[] | null;
  // spotify-sourced
  photo?: string | null;
  genres?: string[];
  // Deezer fans (Spotify no longer returns followers to this app).
  fans?: number | null;
  releasedAlbums?: SpotifyArtistAlbum[];
  upcomingAlbums?: SpotifyArtistAlbum[];
};
