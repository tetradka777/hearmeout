'use client';

import { Loading } from '../ui/Loading';
import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import { regionDisplayName, toLocale } from '@/lib/i18n';
import { useArtistPhoto } from '@/lib/artistPhotos';
import { useImageMaterial } from '@/lib/imageColor';
import type { Device } from '@/lib/types';
import type { ConcertFeedItem } from '@/app/api/concerts/route';
import { ArtistAvatar } from '../ui/ArtistName';
import { FestivalCard } from '../ConcertsFeed';
import { eventCopy } from '@/lib/eventCopy';
import { isFestivalName } from '@/lib/musicEvents';
import { concertDetailState } from '@/lib/concertDetailState';

// One artist's upcoming shows (Discover → concerts → a card): the artist on
// a card over their blurred photo, then every date with its city and venue,
// each a link to its tickets. Read from the same concerts feed Discover
// shows, so it opens at once.
export function ConcertsScreen(_props: { device: Device }) {
  const { t, state, me, language, openSpotifyArtist, showScreen } = useApp();
  const who = state.viewingConcerts;
  const region = me?.region ?? null;
  const feed = useCachedJson<{ configured: boolean; items: ConcertFeedItem[] }>(me && who && state.activeScreen === 'concerts' ? `/api/concerts${region ? `?country=${encodeURIComponent(region)}` : ''}` : null);
  const known = (feed.data?.items || []).find((c) => c.artist === who?.name && c.photo)?.photo ?? null;
  const looked = useArtistPhoto(who?.name ?? '', !!who && !known, who?.id);
  const photo = known || looked;
  const material = useImageMaterial(photo);
  if (!who) return null;
  const shows = (feed.data?.items || []).filter((c) => c.artist === who.name && c.kind!=='festival' && !isFestivalName(c.name)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const festivals=(feed.data?.items||[]).filter(c=>(c.kind==='festival'||isFestivalName(c.name))&&(c.artist===who.name||c.lineup?.includes(who.name)));
  const id = who.id ?? shows[0]?.artistId ?? null;
  const loc = toLocale(language);
  const thisYear = new Date().getFullYear();
  const detail = concertDetailState(feed.data, feed.failed, shows.length);
  const empty = detail === 'empty';

  return (
    <>
      <div className="tile cnh19 t-material58" style={material.style} data-material-pending={material.pending || undefined}>
        <ArtistAvatar name={who.name} id={id} photo={photo} size={112} />
        <div className="g">
          <p className="k">{t('concerts.title')}</p>
          <h1>{who.name}</h1>
          {detail === 'shows' && <p className="m">{t('concerts.datesN', { n: shows.length })}</p>}
          {id && <button className="btn ghost" onClick={() => openSpotifyArtist(id, who.name)}>{t('fanclub.artistPage')}</button>}
        </div>
      </div>

      {detail === 'loading' ? <Loading shape="concert" /> : detail !== 'shows' ? (
        <section className="concert16-state" role="status" aria-label={empty ? t('concerts.emptyTitle') : t('concerts.unavailable')}>
          <span className="concert16-symbol" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="7" width="22" height="20" rx="4"/><path d="M10 4v6M22 4v6M5 13h22M11 18h3m4 0h3m-10 5h3"/></svg></span>
          <h2>{empty ? t('concerts.emptyTitle') : t('concerts.unavailable')}</h2>
          <p>{empty ? t('concerts.emptyBody') : t('concerts.unavailableBody')}</p>
          {detail === 'failed' ? <button className="btn" onClick={feed.reload}>{t('crash.retry')}</button> : <button className="btn" onClick={() => showScreen('discover')}>{t('concerts.discoverMore')}</button>}
        </section>
      ) : (
        <div className="cnl19">
          {shows.map((c) => {
            const d = new Date(`${c.date}T00:00:00Z`);
            const place = [c.city, c.country ? regionDisplayName(c.country, language) : null].filter(Boolean).join(', ') || c.name;
            const inner = (
              <>
                <span className="dt">
                  <b>{d.toLocaleDateString(loc, { day: 'numeric', timeZone: 'UTC' })}</b>
                  <small>{d.toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' })}</small>
                </span>
                <span className="g">
                  <b>{place}</b>
                  <small>{[d.toLocaleDateString(loc, { weekday: 'long', timeZone: 'UTC' }), d.getUTCFullYear() !== thisYear ? String(d.getUTCFullYear()) : null, c.time ? c.time.slice(0, 5) : null].filter(Boolean).join(' · ')}</small>
                  {c.venue && <small className="vn">{c.venue}</small>}
                </span>
                {c.url && <span className="tk">{t('concerts.tickets')} →</span>}
              </>
            );
            return c.url
              ? <a className="cn" key={c.id} href={c.url} target="_blank" rel="noreferrer">{inner}</a>
              : <div className="cn" key={c.id}>{inner}</div>;
          })}
        </div>
      )}
      {!!festivals.length&&<section className="sec"><h2>{eventCopy(language).festivals}</h2><div className="stack">{festivals.map(event=><FestivalCard key={event.id} event={event}/>)}</div></section>}
    </>
  );
}
