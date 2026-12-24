'use client';
import { useMotionVariant } from '@/lib/useMotionVariant';
import { Loading } from '../ui/Loading';
import { useScopedState } from '@/lib/useScopedState';

import { resolveAlbum } from '@/lib/resolveAlbum';

import { ArtworkBackdrop } from '../ui/ArtworkBackdrop';
import { FanClubPanel } from './FanClubScreen';
import { useEffect, useMemo, useState } from 'react';
import { useTabRail } from '@/lib/useTabRail';
import { blurStyle } from '@/lib/imageColor';
import { fmt1, fmtHours } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import { cachedJson, peekJson, storeJson, useCachedJson } from '@/lib/cachedJson';
import { usePlayer, type QueueTrack } from '@/lib/PlayerContext';
import type { ApiUser, Device, SpotifyArtistAlbum } from '@/lib/types';
import type { ArtistTopTrack } from '@/lib/spotifyCatalog';
import type { Concert } from '@/lib/concerts';
import { FestivalCard } from '../ConcertsFeed';
import { eventCopy } from '@/lib/eventCopy';
import { isFestivalName } from '@/lib/musicEvents';
import { coverArtUrl } from '@/lib/musicbrainz';
import { regionDisplayName, toLocale } from '@/lib/i18n';
import { CoverArt } from '../ui/CoverArt';
import { AlbumShelfCard, ReviewCard } from '../ui/SuperCards';
import { HeartIcon, PlayIcon } from '../ui/Icons';
import { Initial } from '../ui/Initial';
import { userAvatarStyle } from '@/lib/format';
import { ArtistAvatar } from '../ui/ArtistName';
import { MascotIcon } from '../redesign/icons';

type ArtistTab = 'club' | 'popular' | 'albums' | 'reviews' | 'concerts';
type FriendReview = { user: ApiUser; albumId: string; stars: number; review: string; createdAt: string };

function SpotifyAlbumCard({ album, artist, artistId, onOpen, unreleasedLabel, score, scoreLabel }: {
  album: SpotifyArtistAlbum;
  artist: string;
  artistId: string;
  onOpen: (id: string) => void;
  unreleasedLabel?: string;
  score?: number;
  scoreLabel?: string;
}) {
  return (
    <div className="release72">
      <AlbumShelfCard cover={album.cover} title={album.title} artist={artist} artistId={artistId}
        score={score} onClick={() => onOpen(album.id)} />
      <small>{unreleasedLabel ?? `${album.year ?? '—'}${scoreLabel ? ` · ${scoreLabel}` : ''}`}</small>
    </div>
  );
}

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// vArtist() in reference/app.js (spec 6.7 / 13.10): ink header with play,
// love and Follow, genre / community / top-fan chips, "You and …" and
// Community tiles, then the Popular / Albums / Reviews / Concerts tabs.
export function ArtistScreen({ device: _device }: { device: Device }) {
  const { t, language, state, me, albumRatings, myRatings, openArtist, openAlbum, openSpotifyArtist, showScreen, showToast, lovedItems, lovePending, toggleLoved, viewFriend } = useApp();
  const { playQueue, currentTrack, playing } = usePlayer();
  const art = state.currentArtist;
  const [resolvingGroup, setResolvingGroup] = useState<string | null>(null);
  const [trackRetry, setTrackRetry] = useState(0);
  const [savingMembership, setSavingMembership] = useState(false);
  const [tab, setTab] = useScopedState<ArtistTab>(state.viewingFanClub?.id, state.viewingFanClub?.id === art?.id && !!art ? 'club' : 'popular');
  const tabsRef = useTabRail<HTMLDivElement>(tab, state.activeScreen === 'artist' && !!art?.id);
  const [topTracks, setTopTracks] = useState<ArtistTopTrack[] | null | 'error'>(() => art?.source === 'spotify' ? peekJson<{ tracks: ArtistTopTrack[] }>(`/api/artist/${art.id}/top-tracks`)?.tracks ?? null : null);
  // null = not loaded; configured=false = no Ticketmaster key on the server.
  const [concerts, setConcerts] = useScopedState<{ configured: boolean; list: Concert[] } | 'error' | null>(me?.region, null);

  const isSpotify = art?.source === 'spotify';

  // Through the browser's shared cache (lib/cachedJson): an artist seen
  // before opens with all of it at once, refreshed quietly.
  type Fan = { id: string; name: string; handle: string; avatarUrl: string | null; hours: number };
  const fanData = useCachedJson<{ topFan: Fan | null; fans?: Fan[] }>(art && isSpotify && art.name ? `/api/artist/${art.id}/top-fan?name=${encodeURIComponent(art.name)}` : null).data;
  const topFan = fanData?.topFan ?? null;
  const fans = fanData?.fans ?? [];
  const followUrl = art && isSpotify && me ? `/api/artist/${art.id}/follow` : null;
  const following = !!useCachedJson<{ following: boolean }>(followUrl).data?.following;
  const setFollowing = (v: boolean) => { if (followUrl) storeJson(followUrl, { following: v }); };



  const artistId = art?.id, artistName = art?.name;
  useEffect(() => {
    if (!artistId || !isSpotify) return;
    let cancelled = false;
    // The last copy shows at once (kept in the browser), then it's refreshed.
    const storeKey = `/api/artist/${artistId}/top-tracks`;
    const stored = peekJson<{ tracks: ArtistTopTrack[] }>(storeKey);
    cachedJson<{ tracks: ArtistTopTrack[]; limited?: boolean }>(`${storeKey}?name=${encodeURIComponent(artistName ?? "")}`, { maxAgeMs: 15 * 60000 })
      .then((d: { tracks: ArtistTopTrack[]; limited?: boolean } | null) => {
        if (cancelled) return;
        if (d && !d.limited) storeJson(storeKey, d);
        if (d && !(d.limited && stored)) setTopTracks(d.tracks);
        else if (!d && !stored) setTopTracks('error');
      })
      .catch(() => { if (!cancelled && !stored) setTopTracks('error'); });
    return () => { cancelled = true; };
  }, [artistId, artistName, isSpotify, trackRetry]);

  // Concerts load lazily, the first time the tab is opened for this artist.
  useEffect(() => {
    if (!art || !isSpotify || tab !== 'concerts' || concerts !== null) return;
    let cancelled = false;
    const country = me?.region ? `&country=${encodeURIComponent(me.region)}` : '';
    fetch(`/api/artist/${art.id}/concerts?name=${encodeURIComponent(art.name)}${country}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled) setConcerts(d ? { configured: !!d.configured, list: d.concerts || [] } : 'error'); })
      .catch(() => { if (!cancelled) setConcerts('error'); });
    return () => { cancelled = true; };
  }, [art, isSpotify, tab, concerts, me?.region, setConcerts]);

  const albumIdsKey = (art?.releasedAlbums || []).map((al) => al.id).join(',');
  const reviewRequest = useCachedJson<{ reviews: FriendReview[] }>(art && isSpotify && tab === 'reviews' && albumIdsKey ? `/api/artist/${art.id}/reviews?albums=${encodeURIComponent(albumIdsKey)}` : null, {sensitive:true});
  const reviews = albumIdsKey ? reviewRequest.data?.reviews ?? null : [];
  const tabMotion = useMotionVariant(`${tab}:${art?.loading?'loading':art?.error?'error':'ready'}:${tab==='popular'?topTracks===null?'loading':'ready':tab==='reviews'?reviews===null?'loading':'ready':tab==='concerts'?concerts===null?'loading':'ready':''}`);

  const openMbGroup = async (title: string, artistName: string, groupId: string) => {
    if (resolvingGroup) return;
    setResolvingGroup(groupId);
    try {
      const result = await resolveAlbum(title, artistName);
      if (!result.id) { showToast(t(result.error === 'not_found' ? 'toast.albumOpenFailed' : 'toast.albumUnavailable')); return; }
      openAlbum(result.id);
    } catch {
      showToast(t('toast.albumUnavailable'));
    } finally {
      setResolvingGroup(null);
    }
  };

  const communityScore = useMemo(() => {
    if (!art?.releasedAlbums) return null;
    let sum = 0, ratingsCount = 0, albumsWithRatings = 0;
    for (const al of art.releasedAlbums) {
      const info = albumRatings[al.id];
      if (info) { sum += info.avg * info.count; ratingsCount += info.count; albumsWithRatings++; }
    }
    if (!ratingsCount) return null;
    return { avg: sum / ratingsCount, count: ratingsCount, albumsWithRatings };
  }, [art, albumRatings]);

  const myScoreByAlbum = useMemo(() => new Map(myRatings.map((r) => [r.albumId, r.stars] as const)), [myRatings]);

  const yourStats = useMemo(() => {
    if (!art?.releasedAlbums) return null;
    const ids = new Set(art.releasedAlbums.map((al) => al.id));
    const mine = myRatings.filter((r) => ids.has(r.albumId));
    if (!mine.length) return null;
    const top = [...mine].sort((a, b) => b.stars - a.stars)[0];
    const topAlbum = art.releasedAlbums.find((al) => al.id === top.albumId) ?? null;
    return { count: mine.length, avg: mine.reduce((s, r) => s + r.stars, 0) / mine.length, best: topAlbum, bestScore: top.stars };
  }, [art, myRatings]);

  if (!art) {
    return (
      <>
        <div className="recovery14-inline"><span className="recovery14-inline-mark" aria-hidden="true"/><h2>{t('artist.notSelected')}</h2><p>Choose an artist to explore their music.</p><button className="btn" onClick={() => showScreen('discover')}>find an artist</button></div>
      </>
    );
  }

  const isLoved = lovedItems.some((li) => li.type === 'artist' && li.title === art.name);

  if (isSpotify) {
    const tracks = Array.isArray(topTracks) ? topTracks : [];
    const queue: QueueTrack[] = tracks.map((tr) => ({ title: tr.title, artist: art.name, cover: tr.albumCover, albumId: tr.albumId, spotifyId: tr.albumId }));

    const lovedTrack = (title: string) => lovedItems.some((li) => li.type === 'track' && li.title === title && li.artist === art.name);

    const toggleFollow = async () => {
      if (savingMembership) return;
      setSavingMembership(true);
      const next = !following;
      setFollowing(next);
      const res = await fetch(`/api/artist/${art.id}/follow`, next
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: art.name }) }
        : { method: 'DELETE' }).catch(() => null);
      setSavingMembership(false);
      if (!res?.ok) { setFollowing(!next); showToast(t('artist.followFailed')); return; }
      showToast(t(next ? 'artist.followedToast' : 'artist.unfollowedToast', { name: art.name }));
      void cachedJson('/api/fanclubs', { force: true });
      void cachedJson(`/api/fanclubs/${art.id}?name=${encodeURIComponent(art.name)}`, { force: true });
    };

    let body;
    if (tab === 'club') {
      body = <FanClubPanel key={art.id} id={art.id} name={art.name} />;
    } else if (art.loading) {
      body = <Loading shape="album" />;
    } else if (art.error) {
      body = (
        <div className="tile t-soft2 empty">
          <MascotIcon />
          <h3>{art.error}</h3>
          <button className="btn" onClick={() => openSpotifyArtist(art.id, art.name, true)}>{t('states.errorCta')}</button>
        </div>
      );
    } else if (tab === 'popular') {
      // Each track a card over its album's cover, blurred.
      body = (
        <div className="ptl16">
          {topTracks === "error" ? <button className="btn" onClick={() => { setTopTracks(null); setTrackRetry(n => n + 1); }}>{t("crash.retry")}</button> : topTracks === null ? <Loading shape="track" />
            : !tracks.length ? <p className="muted">{t('artist.popularEmpty')}</p>
            : tracks.map((tr, i) => {
              const score = myScoreByAlbum.get(tr.albumId);
              const isCur = currentTrack?.albumId === tr.albumId && currentTrack?.title === tr.title;
              return (
                <div className="row poprow ptr16 t-material58 material60dark" key={tr.id}>
                  <span className="num" style={{ fontSize: 22, minWidth: 28, opacity: 0.8, whiteSpace: 'nowrap' }}>{i + 1}</span>
                  <button className="rowlink" disabled={!tr.albumId} onClick={() => tr.albumId && openAlbum(tr.albumId)}>
                    <span className="g">
                      <b>{tr.title}</b>
                      <small className="muted" style={{ fontWeight: 600 }}>{formatDuration(tr.durationMs)} · {tr.albumTitle}</small>
                    </span>
                  </button>
                  {score != null
                    ? <span className="tag" style={{ background: 'var(--acc)', color: 'var(--onacc)' }}>{t('artist.youScore', { score: fmt1(score) })}</span>
                    : <span className="tag">{t('artist.notRated')}</span>}
                  <button
                    className={`ib love${lovedTrack(tr.title) ? ' on' : ''}`}
                    aria-pressed={lovedTrack(tr.title)}
                    aria-label={lovedTrack(tr.title) ? t('album.removeFromLoved') : t('album.addToLoved')}
                    aria-busy={lovePending('track', tr.title, art.name)} onClick={() => toggleLoved('track', tr.title, art.name, tr.id, tr.albumCover)}
                  >
                    <HeartIcon />
                  </button>
                  <button className="ib" onClick={() => playQueue(queue, i)} aria-label={t('album.playPreviewOf', { title: tr.title })}>
                    {isCur && playing ? <span className="eq"><b /><b /><b /></span> : <PlayIcon size={14} />}
                  </button>
                </div>
              );
            })}
        </div>
      );
    } else if (tab === 'albums') {
      body = (
        <>
          <h3 style={{ marginBottom: 10 }}>{t('artist.released')}</h3>
          {art.releasedAlbums?.length ? (
            <div className="cgrid">
              {art.releasedAlbums.map((al) => {
                const mine = myScoreByAlbum.get(al.id);
                const community = albumRatings[al.id]?.avg;
                return (
                  <SpotifyAlbumCard
                    key={al.id}
                    album={al}
                    artist={art.name} artistId={art.id}
                    onOpen={openAlbum}
                    score={mine ?? community}
                    scoreLabel={mine != null ? t('artist.yourScoreLabel') : community != null ? t('artist.communityScoreLabel') : undefined}
                  />
                );
              })}
            </div>
          ) : <p className="muted">{t('artist.notFound')}</p>}
          {!!art.upcomingAlbums?.length && (
            <>
              <h3 style={{ margin: '26px 0 10px' }}>{t('artist.announced')}</h3>
              <div className="cgrid">
                {art.upcomingAlbums.map((al) => (
                  <SpotifyAlbumCard key={al.id} album={al} artist={art.name} artistId={art.id} onOpen={openAlbum} unreleasedLabel={t('artist.unreleased')} />
                ))}
              </div>
            </>
          )}
        </>
      );
    } else if (tab === 'reviews') {
      body = (
        <div className="stack">
          {reviewRequest.failed ? <button className="btn" onClick={() => void reviewRequest.reload()}>{t("crash.retry")}</button> : reviews === null ? <Loading shape="review" />
            : !reviews.length ? <div className="notice47 artist54empty"><MascotIcon /><p>{t('artist.reviewsEmpty')}</p></div>
            : reviews.map((rv) => (
              <ReviewCard key={`${rv.user.id}-${rv.albumId}`} user={rv.user} createdAt={rv.createdAt} stars={rv.stars} review={rv.review} albumId={rv.albumId} />
            ))}
        </div>
      );
    } else {
      // Concerts (Ticketmaster, lib/concerts.ts) worldwide, the account's
      // region first.
      // Without a TICKETMASTER_API_KEY on the server, or on an error, the tab
      // falls back to a ticket search for the artist — never invented dates.
      const region = me?.region ? regionDisplayName(me.region, language) : null;
      const searchLink = (
        <a className="btn ghost" href={`https://www.songkick.com/search?query=${encodeURIComponent(art.name)}&type=artists`} target="_blank" rel="noreferrer">{t('artist.findTickets')}</a>
      );
      const list = concerts && concerts !== 'error' && concerts.configured ? concerts.list : null;
      body = (
        <div className="tile">
          <p className="muted" style={{ fontWeight: 600, marginBottom: 6 }}>
            {region ? t('artist.concertsNote', { region }) : t('artist.concertsNoRegion')}
          </p>
          {concerts === null ? (
            <Loading shape="concert" />
          ) : list && list.length ? (
            <div className="cdc15">
              {list.filter(c=>c.kind!=='festival'&&!isFestivalName(c.name)).map((c) => {
                const d = new Date(`${c.date}T00:00:00Z`);
                const inner = (
                  <>
                    <span className="dt"><b>{d.toLocaleDateString(toLocale(language), { day: 'numeric', timeZone: 'UTC' })}</b><small>{d.toLocaleDateString(toLocale(language), { month: 'short', timeZone: 'UTC' })}</small></span>
                    <span className="g">
                      <b>{[c.city, c.country && c.country !== me?.region ? regionDisplayName(c.country, language) : null].filter(Boolean).join(', ') || c.name}</b>
                      <small>{[c.venue, c.time ? c.time.slice(0, 5) : null].filter(Boolean).join(' · ')}</small>
                    </span>
                  </>
                );
                return c.url
                  ? <a className="cd" key={c.id} href={c.url} target="_blank" rel="noreferrer">{inner}</a>
                  : <div className="cd" key={c.id}>{inner}</div>;
              })}
              {list.some(c=>c.kind==='festival'||isFestivalName(c.name))&&<section className="sec"><h2>{eventCopy(language).festivals}</h2><div className="stack">{list.filter(c=>c.kind==='festival'||isFestivalName(c.name)).map(event=><FestivalCard key={event.id} event={event}/>)}</div></section>}
            </div>
          ) : (
            <div className="row">
              <span className="g">
                <b>{art.name}</b>
                <small className="muted" style={{ fontWeight: 600 }}>{list ? t('artist.concertsNoneAnywhere') : t('artist.concertsEmpty')}</small>
              </span>
              {searchLink}
            </div>
          )}
        </div>
      );
    }

    const TABS: { key: ArtistTab; label: string }[] = [
      { key: 'club', label: t('fanclub.eyebrow') },
      { key: 'popular', label: t('artist.tabPopular') },
      { key: 'albums', label: t('artist.tabAlbums') },
      { key: 'reviews', label: t('artist.tabReviews') },
      { key: 'concerts', label: t('artist.tabConcerts') },
    ];

    return (
      <>
        {state.activeScreen === "artist" && <ArtworkBackdrop image={art.photo} />}
        <div className="tile artist47 t-material58 material60dark material60blur artwork71" style={blurStyle(art.photo, 320)}>
          <CoverArt url={art.photo ?? undefined} fallbackLetter={art.name[0] || '?'} className="ph" />
          <div className="artist54intro">
            <h1 className="big" title={art.name} style={{ margin: 0, fontSize: 'clamp(34px,7vw,60px)' }}>{art.name}</h1>
            {art.fans != null && art.fans > 0 && (
              <p className="muted" style={{ fontWeight: 600, marginTop: 4 }}>
                {t('artist.fansCount', { count: art.fans.toLocaleString(language) })}
              </p>
            )}
            <div className="chips" style={{ margin: '10px 0 0' }}>
              {(art.genres || []).map((g) => <span className="chip on" key={g} style={{ fontSize: 13, padding: '5px 12px' }}>{g}</span>)}
              {topFan && (
                <button className="chip" onClick={() => viewFriend(topFan.id)} style={{ fontSize: 13, padding: '5px 12px' }}>
                  {t('artist.topFanChip', { name: topFan.name, hours: topFan.hours })}
                </button>
              )}
            </div>
            {(yourStats || communityScore) && <dl className="artist54metrics">
              {yourStats && <>
                <div><dt>{t('artist.yourRatedCount')}</dt><dd>{yourStats.count}</dd></div>
                <div><dt>{t('artist.yourAverage')}</dt><dd>{fmt1(yourStats.avg)}</dd></div>
              </>}
              {communityScore && <div><dt>{t('artist.communityTile', { count: communityScore.count })}</dt><dd>{fmt1(communityScore.avg)}</dd></div>}
            </dl>}
          </div>
          <div className="artist54actions">
            <button className="play" disabled={!queue.length} onClick={() => queue.length && playQueue(queue, 0)} aria-label={t('artist.playTop')}><PlayIcon size={24} /></button>
            <button className={`btn ghost love${isLoved ? ' on' : ''}`} aria-pressed={isLoved} aria-label={isLoved ? t('album.removeFromLoved') : t('album.addToLoved')} aria-busy={lovePending('artist', art.name, null)} onClick={() => toggleLoved('artist', art.name, null, art.id, art.photo ?? null)}>
              <HeartIcon />
            </button>
            <button className={`btn lg${following ? '' : ' ghost'}`} disabled={savingMembership} aria-pressed={following} onClick={toggleFollow}>
              {following ? t('fanclub.leave') : t('fandoms.join')}
            </button>
          </div>
        </div>

        <div className="section51tabs artist51tabs" ref={tabsRef} role="group" aria-label={art.name}>
          {TABS.map((tb) => (
            <button key={tb.key} aria-pressed={tab === tb.key} onClick={() => setTab(tb.key)}>{tb.label}</button>
          ))}
        </div>
        <div className="motion25-artist-panel" data-motion-panel={tabMotion}>{body}</div>

        {/* Friends who listen: at the end, after the music itself. */}
        {fans.length > 0 && (
          <section className="artist51friends">
            <h2>{t('artist.friendsWhoListen', { name: art.name })}</h2>
            <ul>{fans.map(f => <li key={f.id}>
              <button onClick={() => viewFriend(f.id)}><ArtistFriendAvatar user={f} /><b>{f.name}</b><span>{fmtHours(f.hours)} {t('unit.h')}</span><i className="ic ic-chev" aria-hidden="true" /></button>
            </li>)}</ul>
          </section>
        )}
      </>
    );
  }

  // Open-library (MusicBrainz) fallback, spec 13.10: simple grid, no
  // ratings, genres or top fan.
  let body;
  if (art.loading) {
    body = <Loading shape="album" />;
  } else if (art.error) {
    body = <div className="notice47"><MascotIcon /><p>{art.error}</p><button className="btn" onClick={() => openArtist(art.id, art.name, true)}>{t("crash.retry")}</button></div>;
  } else if (!art.albums || !art.albums.length) {
    body = <div className="notice47"><MascotIcon /><p>{t("artist.notFound")}</p></div>;
  } else {
    body = (
      <>
        <h2 style={{ marginTop: 22 }}>{t('artist.mbAlbums')}</h2>
        <div className="t4">
          {art.albums.map((g) => {
            const year = g['first-release-date'] ? g['first-release-date'].slice(0, 4) : '—';
            return (
              <button key={g.id} onClick={() => openMbGroup(g.title, art.name, g.id)} style={{ textAlign: 'left', color: 'inherit', opacity: resolvingGroup === g.id ? 0.6 : 1 }}>
                <CoverArt url={coverArtUrl(g.id)} fallbackLetter={g.title[0] || '?'} className="cov mb" px={170} style={{ width: '100%', aspectRatio: '1' }} />
                <b style={{ display: 'block', marginTop: 8, fontSize: 14 }}>{g.title}</b>
                <small className="muted" style={{ fontWeight: 600 }}>{year}</small>
                <span className="tag" style={{ marginTop: 6 }}>{t('artist.mbNoRatings')}</span>
              </button>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <>
      {state.activeScreen === "artist" && <ArtworkBackdrop image={art.photo} />}
      <div className="tile artist47 t-material58 material60dark" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
        <ArtistAvatar name={art.name} size={86} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <p className="eyebrow muted" style={{ margin: 0 }}>{t('artist.mbEyebrow')}</p>
          <h1 className="big" title={art.name} style={{ margin: 0, fontSize: 'clamp(34px,7vw,56px)' }}>{art.name}</h1>
        </div>
        {/* Rev 9: how many albums and the years active. */}
        {art.albums && art.albums.length > 0 && (() => {
          const years = art.albums.map((g) => parseInt((g['first-release-date'] || '').slice(0, 4), 10)).filter((y) => y > 0).sort((x, y) => x - y);
          return (
            <div className="s3x" style={{ margin: 0, minWidth: 180 }}>
              <div><b className="num">{art.albums.length}</b><small>{t('artist.mbAlbums')}</small></div>
              {years.length > 0 && <div><b className="num">{years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`}</b><small>{t('artist.mbActive')}</small></div>}
            </div>
          );
        })()}
      </div>
      {body}
    </>
  );
}

function ArtistFriendAvatar({ user }: { user: { name: string; avatarUrl: string | null } }) {
  return <span className="avt" style={userAvatarStyle(user)}>{!user.avatarUrl && <Initial name={user.name} />}</span>;
}
