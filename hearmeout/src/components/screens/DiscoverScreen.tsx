'use client';
import { useMotionVariant } from '@/lib/useMotionVariant';
import { Initial } from '../ui/Initial';
import { CloseIcon, CompassSearchIcon } from '../ui/Icons';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArtistName } from '../ui/ArtistName';
import { fmt1 } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Album, Device, DiscoverMatchPerson } from '@/lib/types';
import { userAvatarStyle } from '@/lib/format';
import { CoverArt } from '../ui/CoverArt';
import { AlbumShelfCard, ArtistShelfCard, ReviewCard, Shelf } from '../ui/SuperCards';
import { FanClubsForYou } from '../FanClubs';
import { LiveLibrarySearch } from '../LiveLibrarySearch';
import { SearchSuggestions } from '../SearchSuggestions';
import { foldMusicQuery, createMusicRanker, suggestMusicNames, alternativeMusicQueries } from '@/lib/forgivingSearch';
import { PopularNowSection } from '../PopularNowSection';
import { ConcertsFeed } from '../ConcertsFeed';
import { RisingArtists } from '../RisingArtists';
import { MascotIcon } from '../redesign/icons';
import { cachedJson, ownerVersion, peekJson, useCachedJson } from '@/lib/cachedJson';
import { useAlbums } from '@/lib/useAlbum';
import { useTabRail } from '@/lib/useTabRail';
import { FanClubReleases } from '../FanClubReleases';
import { ComingSoon } from '../ComingSoon';
import { DeferredSection } from '../DeferredSection';

type PersonResult = { id: string; name: string; handle: string; avatarUrl: string | null; score?: number; sharedAlbums?: number };

function PersonRow({ person, compact = false }: { person: PersonResult; compact?: boolean }) {
  const { t, me, friendRequests, addFriend, viewFriend } = useApp();
  if (!me) return null;
  const isMe = person.id === me.id;
  const isFriend = me.friends.some((f) => f.id === person.id);
  const isPending = friendRequests.outgoing.some((r) => r.user.id === person.id);
  return (
    <div className="row">
      <button className="rowlink" onClick={() => viewFriend(person.id)}>
        {compact ? (
          <CoverArt as="span" className="dot" fallbackLetter="" ariaHidden url={person.avatarUrl ?? undefined} px={132}>
            <Initial name={person.name} />
          </CoverArt>
        ) : <span className="dot" style={userAvatarStyle(person)}>{!person.avatarUrl && <Initial name={person.name} />}</span>}
        <span className="g">
          <b title={person.name}>{person.name}</b>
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
function ArtistChip({ name, id, avg }: { name: string; id?: string | null; avg: number | null }) {
  const { t, openSpotifyArtist, showToast } = useApp();
  const [resolving, setResolving] = useState(false);
  return (
    <ArtistShelfCard name={name} id={id} sub={resolving ? t('app.loading') : avg == null ? undefined : fmt1(avg)}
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
    />
  );
}

// Search results as rows (rev 10c/11): cover, title, artist · year, the
// community score and your own.
function AlbumRow({ album: a }: { album: Album }) {
  const { t, albumRatings, myRatings, spotifyCovers, openAlbum } = useApp();
  const score = albumRatings[a.id]?.avg;
  const mine = myRatings.find((r) => r.albumId === a.id)?.stars;
  return (
    <div className="record69">
      <CoverArt url={spotifyCovers[a.id] || a.cover} fallbackLetter={a.artist[0] || '?'} className="cov" px={48} style={{ width: 48, height: 48 }} />
      <div className="g">
        <button className="title69" onClick={() => openAlbum(a.id)}><b title={a.title}>{a.title}</b></button>
        <small><ArtistName name={a.artist} id={a.artistId} noAvatar />{a.year ? ' · ' + a.year : ''}</small>
      </div>
      <span className="scores69">
        {score != null && <b className="num">{fmt1(score)}</b>}
        {mine != null && <span className="tag on9">{t('stats.youRated', { score: fmt1(mine) })}</span>}
      </span>
    </div>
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

const filters = {
  all: 'home.filterAll', people: 'discover.people', artists: 'discover.artistsHeading', albums: 'discover.albumsHeading',
} as const;
type Filter = keyof typeof filters;

function Discovery() {
  const { t, me } = useApp();
  const recent = useCachedJson<{ reviews: Parameters<typeof ReviewCard>[0][] }>('/api/reviews/recent?from=0', {sensitive:true});
  const picks = (recent.data?.reviews ?? []).filter(r => r.review?.trim()).slice(0, 3);
  const loaded = useAlbums(picks.map(r => r.albumId));
  const readable = picks.filter(r => loaded.some(a => a.id === r.albumId));
  return <div className="discovery69">
    <FanClubReleases />
    <PopularNowSection genre="all" />
    <DeferredSection screen="discover" warmUrl="/api/rising"><RisingArtists /></DeferredSection>
    <DeferredSection screen="discover"><TopRatedShelf genre="all" /></DeferredSection>
    <DeferredSection screen="discover" warmUrl={`/api/concerts${me?.region ? '?country=' + encodeURIComponent(me.region) : ''}`}><ConcertsFeed /></DeferredSection>
    {readable.length > 0 && <Shelf title={t('discover.reviewsWorthReading')} className="picks69">{readable.map(r => <ReviewCard key={r.albumId + r.user.id} {...r} />)}</Shelf>}
    <DeferredSection screen="discover" warmUrl="/api/fanclubs?suggest=0"><FanClubsForYou /></DeferredSection>
    <DeferredSection screen="discover"><ComingSoon /></DeferredSection>
  </div>;
}

// History is the source of truth for browse vs. search, including entries
// restored from a different screen without a new input event.
function subscribeSearchHistory(update: () => void) {
  window.addEventListener('popstate', update);
  return () => window.removeEventListener('popstate', update);
}
function readSearchHistory(): boolean | null {
  const entry = window.history.state;
  return entry?.activeScreen === 'discover' ? Boolean(entry.searchOpen) : null;
}
const serverSearchHistory = () => null;

export function DiscoverScreen(_props: { device: Device }) {
  const { t, me, state, albums, albumRatings, setSearchQuery } = useApp();
  const [peopleResult, setPeopleResult] = useState<{ query: string; attempt: number; owner: number; results: PersonResult[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [localSearching, setSearching] = useState(false);
  const historySearching = useSyncExternalStore(subscribeSearchHistory, readSearchHistory, serverSearchHistory);
  const searching = historySearching ?? localSearching;
  const [filter, setFilter] = useState<Filter>('all');
  const query = state.searchQuery;
  const searchOwner = ownerVersion();
  const inputRef = useRef<HTMLInputElement>(null);
  const browseY = useRef(0);
  const positions = useRef<Partial<Record<Filter, number>>>({});
  const pendingY = useRef<number | null>(null);
  const closing = useRef(false);
  const active = state.activeScreen === 'discover';
  const rail = useTabRail<HTMLDivElement>(filter, active && searching);
  useEffect(() => {
    if (!active) return;
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
          document.querySelector('dialog[open], [role=dialog][aria-modal=true]') ||
          (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]'))) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, [active]);
  // Screen-level history remains owned by AppShell. Only restore local switches here.
  useLayoutEffect(() => {
    if (!active || pendingY.current === null) return;
    window.scrollTo({ top: pendingY.current, behavior: 'instant' });
    pendingY.current = null;
  }, [active, searching, query, filter]);
  // A pending Back cannot consume a second entry while the transition runs.
  useLayoutEffect(() => { if (active) closing.current = false; }, [active]);
  const start = () => {
    if (!searching && !closing.current) {
      browseY.current = window.scrollY;
      // The query stays in memory, never in the URL or history payload.
      const snapshot = window.history.state;
      if (snapshot?.activeScreen === 'discover' && !snapshot.searchOpen) {
        window.history.pushState({ activeScreen: 'discover', hmoDepth: (snapshot.hmoDepth ?? 0) + 1, searchOpen: true }, '', location.href);
      }
      pendingY.current = positions.current[filter] ?? 0;
      setSearching(true);
    }
  };
  const change = (text: string) => {
    positions.current = {};
    pendingY.current = 0;
    setSearchQuery(text);
  };
  useEffect(() => {
    if (!active) return;
    const restore = (event: PopStateEvent) => {
      if (event.state?.activeScreen !== 'discover') return;
      closing.current = false;
      const open = !!event.state.searchOpen;
      inputRef.current?.blur();
      if (!open) positions.current[filter] = window.scrollY;
      pendingY.current = open ? positions.current[filter] ?? 0 : browseY.current;
      setSearching(open);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [active, filter]);
  const close = () => {
    inputRef.current?.blur();
    if (closing.current) return;
    if (window.history.state?.searchOpen) { closing.current = true; window.history.back(); }
    else {
      pendingY.current = browseY.current;
      setSearching(false);
    }
  };
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const showLive = active && searching && foldMusicQuery(q).length >= 2;
  const resultMotion = useMotionVariant(`${filter}:${searching}:${showLive}:${peopleResult?.query===q && peopleResult.owner===searchOwner ? 'ready':'pending'}`);
  const rankName = useMemo(() => createMusicRanker(q), [q]);

  useEffect(() => {
    if (!active || !searching || !showLive || (filter !== "all" && filter !== "people")) return;
    let cancelled = false;
    const owner = searchOwner;
    const timer = setTimeout(() => {
      cachedJson<PersonResult[]>(`/api/users/search?q=${encodeURIComponent(q)}`)
        .then(results => { if (!cancelled && owner === ownerVersion()) setPeopleResult({ query: q, attempt, owner, results }); });
    }, 220);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, searching, q, showLive, attempt, filter, searchOwner]);


  const albumResults = useMemo(() => {
    if (!showLive) return [];
    const rank = (a: Album) => Math.min(rankName(a.title) * 2, rankName(a.artist) * 2 + 1);
    return albums.map(album => ({ album, rank: rank(album) })).filter(row => Number.isFinite(row.rank))
      .sort((a, b) => a.rank - b.rank).map(row => row.album);
  }, [albums, rankName, showLive]);

  const artistCatalog = useMemo(() => {
    const byName = new Map<string, { name: string; id?: string | null; sum: number; count: number }>();
    for (const a of albums) {
      const key = a.artist.toLowerCase();
      const entry = byName.get(key) || { name: a.artist, id: a.artistId, sum: 0, count: 0 };
      const r = albumRatings[a.id];
      if (r) { entry.sum += r.avg; entry.count += 1; }
      byName.set(key, entry);
    }
    return [...byName.values()].map(e => ({ name: e.name, id: e.id, avg: e.count ? e.sum / e.count : null }));
  }, [albums, albumRatings]);
  const artistResults = useMemo(() => {
    if (!showLive) return [];
    return artistCatalog.map(e => ({ ...e, rank: rankName(e.name) }))
      .filter(e => Number.isFinite(e.rank))
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  }, [artistCatalog, rankName, showLive]);

  if (!me) return null;

  const currentPeople = peopleResult?.query === q && peopleResult.attempt === attempt && peopleResult.owner === searchOwner ? peopleResult : null;
  const people = currentPeople?.results ?? [];
  const users = filter === 'all' || filter === 'people';
  const artists = filter === 'all' || filter === 'artists';
  const records = filter === 'all' || filter === 'albums';
  const hasLocalMusic = (records && albumResults.length > 0) || (artists && artistResults.length > 0);
  const hasLocal = hasLocalMusic || (users && people.length > 0);
  const hasDirectMusic = (artists && artistResults.some(a => a.rank < 10)) || (records && albumResults.some(a => Math.min(rankName(a.title), rankName(a.artist)) < 10));
  const localSuggestions = hasDirectMusic || filter === 'people' ? [] : suggestMusicNames(q, [
    ...(artists ? artistResults.map(a => a.name) : []),
    ...(records ? albumResults.flatMap(a => [a.title, a.artist]) : []),
  ], 3, rankName);
  const selectSuggestion = (name: string) => { change(name); inputRef.current?.focus(); };
  const alternatives = !hasLocal && filter !== 'people' ? alternativeMusicQueries(query) : [];
  const empty = !hasLocal && (!users || currentPeople?.results != null) && <div className="notice47" role="status">
    <span className="search15-empty-icon" aria-hidden="true"><CompassSearchIcon /></span><h3>{t('discover.nothingFoundTitle')}</h3>
    <p>{t('discover.nothingFoundDesc', { query: query.trim() })}</p>
    {filter !== 'people' && <>
      <div className="search14-alternatives">
        {!!alternatives.length && <><span className="search15-try">{t('discover.tryShorter')}</span><div className="search15-options">{alternatives.map(term => <button className="search15-query" key={term} onClick={() => selectSuggestion(term)}>{term}</button>)}</div></>}
        <button className="search15-browse" onClick={close}>{t('discover.browseMusic')}</button>
      </div>
    </>}
  </div>;

  return (
    <section className="search69" onKeyDown={event => {
      if (searching && event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); close(); }
    }}>
      <h1 className="sr">{t('discover.searchAria')}</h1>
      <div className="bar69" role="search">
        <div className="line69">
          {searching && <button className="back47" aria-label={t('artist.back')} onClick={close}><i className="arr47" /></button>}
          <div className="search54field">
            <CompassSearchIcon />
            <input aria-keyshortcuts="/" ref={inputRef} className="search54input" enterKeyHint="search" type="search" maxLength={120}
              autoComplete="off" autoCapitalize="none" spellCheck={false} onFocus={start}
              placeholder={t('discover.searchPlaceholder')} aria-label={t('discover.searchAria')} value={searching ? query : ''}
              onChange={e => change(e.target.value)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'ArrowDown' && !e.altKey && !e.shiftKey) {
                  const first = e.currentTarget.closest('.search69')?.querySelector<HTMLElement>('.results69 :is(button:enabled,a[href]):not([tabindex="-1"])');
                  if (first) { e.preventDefault(); first.focus(); }
                }
              }} />
            {searching && query && <button className="search54clear" type="button" aria-label={t('track.clear')}
              onMouseDown={e => e.preventDefault()} onClick={() => { change(''); inputRef.current?.focus(); }}><CloseIcon /></button>}
          </div>
        </div>
        {searching && <div className="filters69" ref={rail} role="group" aria-label={t('discover.searchAria')}>
          {(Object.keys(filters) as Filter[]).map(key => <button key={key} aria-pressed={key === filter} onClick={() => {
            if (filter === key) return;
            positions.current[filter] = window.scrollY;
            pendingY.current = positions.current[key] ?? 0;
            setFilter(key);
          }}>{t(filters[key])}</button>)}
        </div>}
      </div>
      <div hidden={searching} data-motion-panel={resultMotion}><Discovery /></div>
      {searching && !showLive && <p className="hint69" data-motion-panel={resultMotion} role="status">{t('discover.minimum')}</p>}
      {searching && showLive && <div className="results69" data-motion-panel={resultMotion}>
        <SearchSuggestions names={localSuggestions} onSelect={selectSuggestion} />
        {!hasLocalMusic && <>
        {users && people.length > 0 && <section>
          <h2>{t('discover.people')}</h2>
          <div className="people69" data-mixed={(filter === 'all' && (artistResults.length > 0 || albumResults.length > 0)) || undefined}>{people.map(p => <PersonRow compact key={p.id} person={p} />)}</div>
        </section>}
        {users && !currentPeople && <p role="status">{t('discover.people')} · {t('discover.searching')}</p>}
        {users && currentPeople?.results === null && <div role="status">{t('discover.people')} · {t('generic.loadError')} <button className="btn" onClick={() => setAttempt(n => n + 1)}>{t('crash.retry')}</button></div>}
        </>}
        {artists && artistResults.length > 0 && <section className="artistResult91">
          <h2>{t('discover.artistsHeading')}</h2>
          <div className="artists69">{artistResults.slice(0, 12).map(a => <ArtistChip key={a.name} {...a} />)}</div>
        </section>}
        {records && albumResults.length > 0 && <section className="albumResult91">
          <h2>{t('discover.albumsHeading')}</h2>
          <div className="records69">{albumResults.slice(0, 12).map(a => <AlbumRow key={a.id} album={a} />)}</div>
        </section>}
        {hasLocalMusic && <>
        {users && people.length > 0 && <section>
          <h2>{t('discover.people')}</h2>
          <div className="people69" data-mixed={(filter === 'all' && (artistResults.length > 0 || albumResults.length > 0)) || undefined}>{people.map(p => <PersonRow compact key={p.id} person={p} />)}</div>
        </section>}
        {users && !currentPeople && <p role="status">{t('discover.people')} · {t('discover.searching')}</p>}
        {users && currentPeople?.results === null && <div role="status">{t('discover.people')} · {t('generic.loadError')} <button className="btn" onClick={() => setAttempt(n => n + 1)}>{t('crash.retry')}</button></div>}
        </>}
        {active && <LiveLibrarySearch key={me.id + ':' + searchOwner + ':' + q + ':' + filter} query={q} artists={artists} records={records} empty={empty} onSuggestion={selectSuggestion} suppressSuggestions={hasDirectMusic || localSuggestions.length > 0} />}
      </div>}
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
