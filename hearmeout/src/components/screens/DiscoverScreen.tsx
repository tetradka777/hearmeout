'use client';
import { Initial } from '../ui/Initial';
import { CloseIcon, CompassSearchIcon } from '../ui/Icons';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArtistAvatar, ArtistName } from '../ui/ArtistName';
import { fmt1 } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Album, Device, DiscoverMatchPerson } from '@/lib/types';
import { userAvatarStyle } from '@/lib/format';
import { CoverArt } from '../ui/CoverArt';
import { AlbumShelfCard, Shelf } from '../ui/SuperCards';
import { FanClubsForYou } from '../FanClubs';
import { LiveLibrarySearch } from '../LiveLibrarySearch';
import { PopularNowSection } from '../PopularNowSection';
import { ConcertsFeed } from '../ConcertsFeed';
import { RisingArtists } from '../RisingArtists';
import { MascotIcon } from '../redesign/icons';
import { cachedJson, peekJson } from '@/lib/cachedJson';
import { DeferredSection } from '../DeferredSection';

type PersonResult = { id: string; name: string; handle: string; avatarUrl: string | null; score?: number; sharedAlbums?: number };

function PersonRow({ person }: { person: PersonResult }) {
  const { t, me, friendRequests, addFriend, viewFriend } = useApp();
  if (!me) return null;
  const isMe = person.id === me.id;
  const isFriend = me.friends.some((f) => f.id === person.id);
  const isPending = friendRequests.outgoing.some((r) => r.user.id === person.id);
  return (
    <div className="row">
      <button className="rowlink" onClick={() => viewFriend(person.id)}>
        <span className="dot" style={userAvatarStyle(person)}>{!person.avatarUrl && <Initial name={person.name} />}</span>
        <span className="g">
          <b>{person.name}</b>
          <small className="muted" style={{ fontWeight: 600 }}>
            @{person.handle.replace(/^@/, '')}{person.score != null ? ` · ${t('match.discoverRowSubtitle', { score: person.score, count: person.sharedAlbums ?? 0 })}` : ''}
          </small>
        </span>
      </button>
      {isMe ? null : isFriend ? (
        <span className="tag">{t('friend.friendsTag')}</span>
      ) : isPending ? (
        <span className="tag">{t('friend.requestSent')}</span>
      ) : (
        <button className="btn" style={{ padding: '8px 16px' }} onClick={() => addFriend(person.handle)}>{t('friend.addFriend')}</button>
      )}
    </div>
  );
}

// Artist search results: derived from our own curated catalog (same source
// as Top Rated) since that's the only place we have real community scores
// per artist. Clicking resolves a real Spotify artist id on demand (like
// LiveLibrarySearch's album resolve) so the row opens a real artist page.
function ArtistChip({ name, avg }: { name: string; avg: number | null }) {
  const { t, openSpotifyArtist, showToast } = useApp();
  const [resolving, setResolving] = useState(false);
  return (
    <button
      className="row"
      style={{ opacity: resolving ? 0.6 : 1 }}
      onClick={async () => {
        if (resolving) return;
        setResolving(true);
        try {
          const res = await fetch(`/api/spotify/resolve-artist?name=${encodeURIComponent(name)}`);
          if (!res.ok) { showToast(t('toast.artistOpenFailed')); return; }
          const { id } = await res.json();
          openSpotifyArtist(id, name);
        } catch {
          showToast(t('toast.artistOpenFailed'));
        } finally {
          setResolving(false);
        }
      }}
    >
      <ArtistAvatar name={name} size={44} />
      <span className="g"><b>{name}</b></span>
      {avg != null && <b className="num" style={{ fontSize: 22, color: 'var(--acct)' }}>{fmt1(avg)}</b>}
    </button>
  );
}

// Search results as rows (rev 10c/11): cover, title, artist · year, the
// community score and your own.
function AlbumRow({ album: a }: { album: Album }) {
  const { t, albumRatings, myRatings, spotifyCovers, openAlbum } = useApp();
  const score = albumRatings[a.id]?.avg;
  const mine = myRatings.find((r) => r.albumId === a.id)?.stars;
  return (
    <button className="row alr10" onClick={() => openAlbum(a.id)}>
      <CoverArt url={spotifyCovers[a.id] || a.cover} fallbackLetter={a.artist[0] || '?'} className="cov" px={48} style={{ width: 48, height: 48 }} />
      <span className="g"><b>{a.title}</b><small className="muted"><ArtistName name={a.artist} id={a.artistId} size={16} /> · {a.year}</small></span>
      {score != null && <b className="num" style={{ fontSize: 22, color: 'var(--acct)' }}>{fmt1(score)}</b>}
      {mine != null && <span className="tag on9">{t('stats.youRated', { score: fmt1(mine) })}</span>}
    </button>
  );
}

// Albums outside the static catalog are looked up as they near the screen.
function useEnsureAlbums(ids: string[]) {
  const { albums, liveAlbums, failedAlbumIds, ensureLiveAlbum } = useApp();
  const key = ids.join(',');
  useEffect(() => {
    for (const id of ids) {
      if (liveAlbums[id] || failedAlbumIds[id] || albums.some((a) => a.id === id || a.spotifyId === id)) continue;
      ensureLiveAlbum(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

const MIN_RATINGS_FOR_TOP = 3;
const TOP_STEP = 25;

// "Top rated": every album rated on the site, the ones with 3+ ratings
// first (by average), then the rest; 50 at first, more as the shelf
// scrolls. Albums outside the catalog are fetched as they come into range.
function TopRatedShelf({ genre }: { genre: string }) {
  const { t, albums, liveAlbums, failedAlbumIds, albumRatings, spotifyCovers, openAlbum } = useApp();
  const [limit, setLimit] = useState(12);
  const ranked = useMemo(() => Object.entries(albumRatings)
    .sort(([, a], [, b]) => Number(b.count >= MIN_RATINGS_FOR_TOP) - Number(a.count >= MIN_RATINGS_FOR_TOP) || b.avg - a.avg || b.count - a.count)
    .map(([id]) => id), [albumRatings]);
  const albumOf = (id: string) => liveAlbums[id] || albums.find((a) => a.id === id || a.spotifyId === id);
  const usable = ranked.filter((id) => !failedAlbumIds[id]);
  const range = usable.slice(0, (limit + 4) * (genre === 'all' ? 1 : 4));
  useEnsureAlbums(range);
  const list = range
    .map((id) => ({ id, a: albumOf(id) }))
    .filter((x): x is { id: string; a: Album } => !!x.a && (genre === 'all' || x.a.genreBucket === genre))
    .slice(0, limit);
  const done = limit >= usable.length;
  if (!list.length) {
    return (
      <section className="sh14">
        <div className="hd"><h2>{t('catalog.topRated')}</h2></div>
        <div className="tile t-soft2 empty"><MascotIcon /><p className="muted" style={{ fontWeight: 600 }}>{t('catalog.topRatedEmpty', { n: MIN_RATINGS_FOR_TOP })}</p></div>
      </section>
    );
  }
  return (
    <Shelf title={t('catalog.topRated')} onMore={() => setLimit((n) => n + TOP_STEP)} done={done}>
      {list.map(({ id, a }) => (
        <AlbumShelfCard
          key={id}
          cover={spotifyCovers[a.id] || a.cover}
          title={a.title}
          artist={a.artist}
          artistId={a.artistId}
          score={albumRatings[id].avg}
          onClick={() => openAlbum(a.id)}
        />
      ))}
    </Shelf>
  );
}

function foldSearch(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").trim();
}

export function DiscoverScreen(_props: { device: Device }) {
  const { t, me, state, albums, albumRatings, setSearchQuery } = useApp();
  const [peopleResult, setPeopleResult] = useState<{ query: string; attempt: number; results: PersonResult[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [library, setLibrary] = useState<{ query: string; status: 'results' | 'empty' | 'unavailable' } | null>(null);

  const query = state.searchQuery;
  const inputRef = useRef<HTMLInputElement>(null);
  const active = state.activeScreen === 'discover';
  useEffect(() => { if (active && !inputRef.current?.value) inputRef.current?.focus({ preventScroll: true }); }, [active]);
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const showLive = active && q.length >= 2;

  useEffect(() => {
    if (!showLive) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      cachedJson<PersonResult[]>(`/api/users/search?q=${encodeURIComponent(q)}`)
        .then(results => { if (!cancelled) setPeopleResult({ query: q, attempt, results }); });
    }, 220);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q, showLive, attempt]);


  const albumResults = useMemo(() => {
    if (!showLive) return [];
    const term = foldSearch(q);
    const rank = (a: Album) => {
      const title = foldSearch(a.title);
      const artist = foldSearch(a.artist);
      return title === term ? 0 : title.startsWith(term) ? 1 : title.includes(term) ? 2 : artist.includes(term) ? 3 : 4;
    };
    return albums.map(album => ({ album, rank: rank(album) })).filter(row => row.rank < 4)
      .sort((a, b) => a.rank - b.rank).map(row => row.album);
  }, [albums, q, showLive]);

  const artistResults = useMemo(() => {
    if (!q) return [];
    const byName = new Map<string, { name: string; sum: number; count: number }>();
    for (const a of albums) {
      const key = a.artist.toLowerCase();
      const entry = byName.get(key) || { name: a.artist, sum: 0, count: 0 };
      const r = albumRatings[a.id];
      if (r) { entry.sum += r.avg; entry.count += 1; }
      byName.set(key, entry);
    }
    return [...byName.values()]
      .filter((e) => foldSearch(e.name).includes(foldSearch(q)))
      .map((e) => ({ name: e.name, avg: e.count ? e.sum / e.count : null }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [albums, albumRatings, q, showLive]);

  if (!me) return null;

  const libraryStatus = library?.query === q ? library.status : null;
  const currentPeople = peopleResult?.query === q && peopleResult.attempt === attempt ? peopleResult : null;
  const people = currentPeople?.results ?? [];
  const peopleFailed = currentPeople !== null && currentPeople.results === null;
  const stillLoading = currentPeople === null || libraryStatus === null;
  const hasAlbums = albumResults.length > 0;
  const hasArtists = artistResults.length > 0;
  const hasPeople = people.length > 0;
  const hasMb = libraryStatus === 'results';
  const anyResults = hasAlbums || hasArtists || hasPeople || hasMb;
  const showNothingFound = showLive && !stillLoading && !anyResults && !peopleFailed && libraryStatus === 'empty';

  return (
    <section className="search53">
      <h1>{t('discover.searchAria')}</h1>
      <div className="search54field" role="search">
        <CompassSearchIcon />
        <input ref={inputRef} className="search54input" enterKeyHint="search" type="search" maxLength={120} placeholder={t('discover.searchPlaceholder')} aria-label={t('discover.searchAria')} value={query} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        {query && <button className="search54clear" type="button" aria-label={t('track.clear')} onClick={() => { setSearchQuery(''); inputRef.current?.focus(); }}><CloseIcon /></button>}
      </div>

      {showLive ? (
        <>
          {hasAlbums && (
            <>
              <h2>{t('discover.albumsHeading')}</h2>
              <div className="tile">{albumResults.slice(0, 12).map((a) => <AlbumRow key={a.id} album={a} />)}</div>
            </>
          )}
          {hasArtists && (
            <>
              <h2 style={{ marginTop: 26 }}>{t('discover.artistsHeading')}</h2>
              <div className="tile t-soft2">{artistResults.map((a) => <ArtistChip key={a.name} name={a.name} avg={a.avg} />)}</div>
            </>
          )}
          {hasPeople && (
            <>
              <h2 style={{ marginTop: 26 }}>{t('discover.people')}</h2>
              <div className="tile">{people.map((p) => <PersonRow key={p.id} person={p} />)}</div>
            </>
          )}
          <LiveLibrarySearch key={q} query={q} onResult={status => setLibrary({ query: q, status })} quietError={hasAlbums || hasArtists || hasPeople} />
          {peopleFailed && !stillLoading && <button className="btn" onClick={() => setAttempt(n => n + 1)}>{t("discover.people")} · {t("crash.retry")}</button>}
          {showNothingFound && (
            <div className="notice47" role="status">
              <MascotIcon />
              <h3>{t('discover.nothingFoundTitle')}</h3>
              <p>{t('discover.nothingFoundDesc', { query: query.trim() })}</p>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}

export function HomeDiscovery() {
  const { t, me } = useApp();
  const [discoverPeople, setDiscoverPeople] = useState<DiscoverMatchPerson[] | null>(() => peekJson<{ people: DiscoverMatchPerson[] }>('/api/match/discover')?.people ?? null);
  useEffect(() => {
    let alive = true;
    cachedJson<{ people: DiscoverMatchPerson[] }>('/api/match/discover').then(d => { if (alive && d) setDiscoverPeople(d.people); });
    return () => { alive = false; };
  }, []);
  return <section className="home53discovery" aria-label={t('nav.discover')}>
    <PopularNowSection genre="all" />
    <DeferredSection screen="catalog" warmUrl="/api/fanclubs?suggest=0"><FanClubsForYou /></DeferredSection>
    <DeferredSection screen="catalog" warmUrl={`/api/concerts${me?.region ? '?country=' + encodeURIComponent(me.region) : ''}`}><ConcertsFeed /></DeferredSection>
    <DeferredSection screen="catalog"><TopRatedShelf genre="all" /></DeferredSection>
    <DeferredSection screen="catalog" warmUrl="/api/rising"><RisingArtists /></DeferredSection>
    {discoverPeople && discoverPeople.length > 0 && (
      <section className="sh14">
        <div className="hd"><h2>{t('discover.peopleYouMayKnow')}</h2></div>
        <div className="tile">{discoverPeople.slice(0, 8).map((p) => <PersonRow key={p.id} person={p} />)}</div>
      </section>
    )}
  </section>;
}
