type Activity = { user_id: string; created_at: string; album_id: string; stars: number };

// Only the existing aggregate count uses all rows. Never use private records
// to select cover art or populate recent activity.
export function groupActivity<T extends Activity>(all: T[], visible: T[], since: string) {
  const counts = new Map<string, number>();
  for (const row of all) {
    if (row.created_at >= since) counts.set(row.user_id, (counts.get(row.user_id) ?? 0) + 1);
  }
  const byUser = new Map<string, number[]>();
  visible.forEach((row, i) => {
    const indices = byUser.get(row.user_id);
    if (indices) indices.push(i);
    else byUser.set(row.user_id, [i]);
  });
  return (members: string[]) => {
    let count = 0;
    const indices: number[] = [];
    for (const id of new Set(members)) {
      count += counts.get(id) ?? 0;
      for (const index of byUser.get(id) ?? []) indices.push(index);
    }
    // Preserve original input order on tied scores and reverse order for
    // equal timestamps, regardless of the ordering of group members.
    indices.sort((a, b) => Number(visible[b].stars) - Number(visible[a].stars) || a - b);
    const covers = new Set<string>();
    for (const index of indices) {
      covers.add(visible[index].album_id);
      if (covers.size === 3) break;
    }
    indices.sort((a, b) => visible[a].created_at === visible[b].created_at
      ? b - a : visible[a].created_at < visible[b].created_at ? 1 : -1);
    return { count, coverAlbumIds: [...covers], recent: indices.slice(0, 2).map(i => visible[i]) };
  };
}
