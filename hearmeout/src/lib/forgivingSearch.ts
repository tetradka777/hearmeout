// Search-only normalization. Do not use for artist identity or resolving IDs.
export function foldMusicQuery(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[’'ʼ]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Optimal string alignment: insert/delete/substitute and adjacent transposition.
// Inputs are capped by the search field and the caller's candidate window.
function typoDistance(a: string, b: string): number {
  let prevPrev: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], prevPrev[j - 2] + 1);
      }
    }
    prevPrev = prev;
    prev = row;
  }
  return prev[b.length];
}

function rankFolded(q: string, n: string): number {
  if (!q || !n) return Infinity;
  if (q === n) return 0;
  if (n.startsWith(q)) return 1;
  if (n.includes(q)) return 2;
  const length = q.replace(/ /g, '').length;
  if (length < 4 || length > 36 || n.length > 200) return Infinity;
  const limit = length < 8 ? 1 : 2;
  const terms = q.split(' ').length;
  const words = n.split(' ');
  let distance = Infinity;
  for (let i = 0; i + terms <= words.length; i++) {
    const candidate = words.slice(i, i + terms).join(' ');
    if (Math.abs(candidate.length - q.length) > limit) continue;
    distance = Math.min(distance, typoDistance(q, candidate));
  }
  // Also forgive spaces/punctuation inserted into a band name.
  const compact = n.replace(/ /g, '');
  const target = q.replace(/ /g, '');
  if (Math.abs(compact.length - target.length) <= limit) distance = Math.min(distance, typoDistance(target, compact));
  return distance <= limit ? 10 + distance : Infinity;
}

export function rankMusicMatch(query: string, name: string): number {
  return rankFolded(foldMusicQuery(query), foldMusicQuery(name));
}

// Scoped to the current query, never a global cache. Most catalog entries
// repeat their artist; avoid repeated normalization/edit-distance on them.
export function createMusicRanker(query: string): (name: string) => number {
  const folded = foldMusicQuery(query);
  const cache = new Map<string, number>();
  return (name) => {
    const saved = cache.get(name);
    if (saved !== undefined) return saved;
    const rank = rankFolded(folded, foldMusicQuery(name));
    if (cache.size < 4096) cache.set(name, rank);
    return rank;
  };
}
export function suggestMusicNames(query: string, names: readonly string[], maximum = 3, rankName = createMusicRanker(query)): string[] {
  const unique = new Map<string, { name: string; rank: number }>();
  for (const name of names) {
    const rank = rankName(name);
    if (!Number.isFinite(rank) || rank < 10) continue;
    const key = foldMusicQuery(name);
    if (!unique.has(key)) unique.set(key, { name, rank });
  }
  return [...unique.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)).slice(0, maximum).map(x => x.name);
}

// One explicit, bounded Lucene fallback, never interpolating user operators.
// Short tokens remain exact; short whole queries don't trigger fuzzy lookups.
export function fuzzyLibraryQuery(query: string): string | null {
  if (/[^\p{L}\p{M}\p{N}\s’'ʼ.,&\-]/u.test(query)) return null;
  const words = foldMusicQuery(query).split(' ').filter(Boolean);
  if (!words.length || words.length > 4 || words.some(w => w.length > 24) || !words.some(w => /^\p{L}{4,}$/u.test(w))) return null;
  return words.map(w => /^\p{L}{4,}$/u.test(w) ? w + '~1' : w).join(' AND ');
}

// If no credible name exists, offer shorter phrases derived from the query;
// do not imply that these are matched artists or invent catalog entities.
export function alternativeMusicQueries(query: string): string[] {
  const words = foldMusicQuery(query).split(' ').filter(Boolean);
  if (words.length <= 1) return [];
  return [...new Set([words.slice(0, Math.min(2, words.length - 1)).join(' '), words[0]])].filter(term => term.length >= 2).slice(0, 2);
}