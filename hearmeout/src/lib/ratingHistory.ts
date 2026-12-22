type Rating = { createdAt: string; stars: number; previousStars?: number | null };

// Stable order for equal timestamps in either direction. Keep the original
// input order for ties in highlights, independently of the visible filters.
export function ratingHistory<T extends Rating>(ratings: T[], sort: 'newest' | 'oldest') {
  let latest: T | undefined;
  let latestAt = -Infinity;
  let highest = ratings[0];
  let lowest = ratings[0];
  let changedMind: T | null = null;
  let changedAt = -Infinity;
  let total = 0;
  const dated: { rating: T; time: number }[] = [];
  for (const rating of ratings) {
    const time = Date.parse(rating.createdAt);
    if (!latest || time > latestAt) {
      latest = rating;
      latestAt = time;
    }
    if (rating.stars > highest.stars) highest = rating;
    if (rating.stars <= lowest.stars) lowest = rating;
    if (rating.previousStars != null && (!changedMind || time > changedAt)) {
      changedMind = rating;
      changedAt = time;
    }
    total += rating.stars;
    dated.push({ rating, time });
  }
  const ordered = dated.sort((a, b) => sort === 'newest' ? b.time - a.time : a.time - b.time).map(item => item.rating);
  return {
    ordered,
    latest,
    highlights: ratings.length ? { highest, lowest, changedMind } : null,
    avgScore: ratings.length ? total / ratings.length : 0,
  };
}
