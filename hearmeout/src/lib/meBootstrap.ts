import type { Me } from './types';

// An older details response cannot reset recently changed account preferences.
export function mergeMeDetails(current: Me | null, full: Me): Me | null {
  if (!current || current.id !== full.id || full.profileDetailsStatus) return current;
  return { ...current, stats: full.stats, genres: full.genres, recentRatings: full.recentRatings,
    top4Albums: current.pinnedAlbums?.length ? current.pinnedAlbums : full.top4Albums,
    minutesToday: full.minutesToday, nowPlaying: full.nowPlaying, email: full.email,
    lastPlayed: full.lastPlayed, friendsSince: full.friendsSince, awards: full.awards,
    profileDetailsStatus: undefined };
}