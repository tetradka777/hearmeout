'use client';

import { CardWait35 } from './ui/Loading';
import { resolveAlbum } from '@/lib/resolveAlbum';

import { useApp } from '@/lib/AppContext';
import { cachedJson, cachedPage } from '@/lib/cachedJson';
import { usePaged } from '@/lib/usePaged';
import type { ChartAlbum, ChartAlbumLite } from '@/lib/appleCharts';
import { AlbumShelfCard, Shelf } from './ui/SuperCards';

type Item = ChartAlbumLite & { spotifyId?: string };

// "Popular now": this week's most played albums (Apple Music's public
// charts, lib/appleCharts) — your region's chart first, using known ids,
// then endlessly on: the top 100 of your country and then of other big
// markets (/api/charts/more), each album once. Those are matched to
// Spotify only when opened.
export function PopularNowSection({ genre }: { genre?: string }) {
  const { t, me, albumRatings, openAlbum, showToast } = useApp();
  const region = me?.region ? encodeURIComponent(me.region) : '';
  const fits = (a: { genreBucket: string | null }) => !genre || genre === 'all' || a.genreBucket === genre;
  const { items, done, failed, more } = usePaged<Item, number>(async (page) => {
    if (page === null) {
      const top = await cachedJson<ChartAlbum[]>(`/api/charts/albums${region ? `?region=${region}` : ''}`);
      if (!top) throw new Error('chart_unavailable');
      return { items: top.filter(fits).map((a) => ({ ...a, country: me?.region || 'us' })), next: 0 };
    }
    const d = await cachedPage<{ albums: ChartAlbumLite[]; next: number | null }>(`/api/charts/more?page=${page}${region ? `&region=${region}` : ''}`);
    return { items: d.albums.filter(fits), next: d.next };
  }, (a) => `${a.title}|${a.artist}`.toLowerCase(), [region, genre], 12);

  const open = async (a: Item) => {
    if (a.spotifyId) { openAlbum(a.spotifyId); return; }
    const result = await resolveAlbum(a.title, a.artist);
    if (!result.id) { showToast(t(result.error === 'not_found' ? 'toast.albumOpenFailed' : 'toast.albumUnavailable')); return; }
    openAlbum(result.id);
  };

  if (!items.length) {
    return (
      <section className="sh14">
        <div className="hd"><h2>{t('catalog.popularNow')}</h2></div>
        {!failed && !done ? <CardWait35 kind="albums" /> : <p className="muted" style={{ fontWeight: 600 }}>{failed ? t('generic.loadError') : t('discover.noneInGenre')}</p>}
        {failed && <button className="btn ghost" onClick={() => void more()}>{t('crash.retry')}</button>}
      </section>
    );
  }
  return (
    <Shelf title={t('catalog.popularNow')} onMore={failed ? undefined : more} done={done} right={failed ? <button className="btn ghost" onClick={() => void more()}>{t('crash.retry')}</button> : undefined}>
      {items.map((a) => {
        const community = a.spotifyId ? albumRatings[a.spotifyId] : undefined;
        return (
          <AlbumShelfCard
            key={`${a.title}|${a.artist}`}
            cover={a.cover}
            title={a.title}
            artist={a.artist}
            score={community?.avg}
            onClick={() => open(a)}
          />
        );
      })}
    </Shelf>
  );
}
