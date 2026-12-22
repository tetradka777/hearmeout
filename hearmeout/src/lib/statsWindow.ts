type Play = { played_at: string; duration_ms: number | null; artist_id: string | null; artist: string | null };
type Period = { start: Date; end: Date };

export function statsWindow<T extends Play>(plays: T[], range: Period, previous: Period | null, now: number) {
  const start = range.start.getTime();
  const end = range.end.getTime();
  const prevStart = previous?.start.getTime() ?? 0;
  // Compare an unfinished week/month with the same elapsed interval.
  const prevEnd = Math.min(previous?.end.getTime() ?? 0, end > now ? prevStart + (now - start) : Infinity);
  const inRange: T[] = [];
  const hourCounts = new Array<number>(24).fill(0);
  const artists = new Set<string>();
  let listenedMs = 0;
  let prevMs = 0;
  for (const play of plays) {
    const date = new Date(play.played_at);
    const time = date.getTime();
    if (time >= prevStart && time < prevEnd) prevMs += play.duration_ms || 0;
    if (!(time >= start && time < end)) continue;
    inRange.push(play);
    listenedMs += play.duration_ms || 0;
    hourCounts[date.getHours()]++;
    const key = play.artist_id || play.artist;
    if (key) artists.add(key);
  }
  return { inRange, hourCounts, artists, listenedMs, prevMs };
}

// Share only concurrent reads for the same account. A failed page must not
// leave an incomplete history in the half-hour cache.
export function firstPlayCache(ttl: number, capacity: number) {
  type Index = Map<string, number>;
  const entries = new Map<string, { at: number; map: Index }>();
  const pending = new Map<string, Promise<Index>>();
  return (userId: string, load: () => Promise<{ map: Index; complete: boolean }>) => {
    const hit = entries.get(userId);
    if (hit && Date.now() - hit.at < ttl) return Promise.resolve(hit.map);
    const running = pending.get(userId);
    if (running) return running;
    entries.delete(userId);
    const request = load().then(({ map, complete }) => {
      if (complete) {
        entries.set(userId, { at: Date.now(), map });
        if (entries.size > capacity) entries.delete(entries.keys().next().value!);
      }
      return map;
    }).finally(() => pending.delete(userId));
    pending.set(userId, request);
    return request;
  };
}
