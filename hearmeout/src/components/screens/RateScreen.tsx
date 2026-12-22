'use client';
import { Loading } from '../ui/Loading';
import { useScopedState } from '@/lib/useScopedState';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { activateHorizontalTab } from '../ui/horizontalTabs';
import { ArtworkBackdrop } from '../ui/ArtworkBackdrop';
import { ArtistName } from '../ui/ArtistName';
import { fmt1 } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Device } from '@/lib/types';
import { CoverArt } from '../ui/CoverArt';
import { HeartIcon, PlayIcon, BookmarkIcon, ShareIcon, SpotifyLogo } from '../ui/Icons';
import { ShareAlbumModal } from '../ShareAlbumModal';
import { RatingControl } from '../RatingControl';
import { ratingVisibility } from '@/lib/ratingInput';
import styles from './AlbumRating.module.css';
import { PreviewButton } from '../redesign/PreviewButton';
import type { QueueTrack } from '@/lib/PlayerContext';
import { usePlayer, prefetchQueueTrack, trackKey } from '@/lib/PlayerContext';
import { albumFriendsUrl, useAlbumJson } from '@/lib/useAlbumJson';
import { AlbumReviews } from '../AlbumReviews';
import { TrackScoreButton, TrackScoreEditor } from '../TrackScore';
import { useCachedJson } from '@/lib/cachedJson';
import type { TrackRatingsResponse } from '@/app/api/track-ratings/route';
import { PersonCards, Phrase } from '../ui/Visual';
import { REVIEW_TAG_ORDER, REVIEW_TAG_LABEL_KEY, MAX_REVIEW_TAGS } from '@/lib/reviewTags';

type FriendRating = { id: string; name: string; avatarUrl: string | null; stars: number };

// "Friends who rated" (spec 6.2): which of the viewer's friends rated this
// exact album.
function FriendsWhoRated({ data }: { data: { ratings: { userId: string; stars: number }[] } | null }) {
  const { t, me, viewFriend } = useApp();
  const hasFriends = !!me?.friends.length;

  if (!data && hasFriends) return null;
  const rows: FriendRating[] = !data ? [] : data.ratings.map((r) => {
    const f = me!.friends.find((x) => x.id === r.userId);
    return { id: r.userId, name: f?.name || '?', avatarUrl: f?.avatarUrl ?? null, stars: r.stars };
  });

  return (
    <div className="tile t-soft2">
      <h2>{t('album.friendsWhoRated')}</h2>
      {rows.length ? (
        <PersonCards people={rows.map((r) => ({ id: r.id, name: r.name, avatarUrl: r.avatarUrl, value: `★ ${fmt1(r.stars)}`, onClick: () => viewFriend(r.id) }))} />
      ) : (
        <p className="muted">{t('album.friendsWhoRatedEmpty')}</p>
      )}
    </div>
  );
}

// The prototype has no separate album-browsing screen: vRate() in
// reference/app.js is one continuous page that shows the cover, friends'
// ratings, tracklist, community stats and reviews alongside the rating
// widget itself — there's no click-through from "browse" to "rate". This
// screen matches that: it's always live, not a form you submit and leave.
export function RateScreen({ device: _device }: { device: Device }) {
  const panelId = useId();
  const {
    state, t, albums, liveAlbums, failedAlbumIds, albumRatings, myRatings, spotifyCovers,
    reviewsVersion, ensureLiveAlbum, lovedItems, lovePending, toggleLoved, laterItems, toggleLaterAlbum, toggleLaterTrack, me,
    setRatingValue, publishRating, showToast, viewHistory, openDiary,
  } = useApp();
  const { playQueue, currentTrack, playing } = usePlayer();

  const staticMatch = albums.find((x) => x.id === state.currentAlbumId);
  const enriched = liveAlbums[state.currentAlbumId];
  const a = enriched || staticMatch;

  useEffect(() => {
    if (state.activeScreen === 'rate' && !enriched) ensureLiveAlbum(state.currentAlbumId, staticMatch?.spotifyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.activeScreen, state.currentAlbumId, enriched]);

  // "your circle": your score plus friends' visible ones (server-side; the
  // same cached answer as "friends who rated").
  const friendScores = useAlbumJson<{ ratings: { userId: string; stars: number }[] }>(a && me && state.activeScreen === 'rate' ? albumFriendsUrl(a.id) : null, reviewsVersion);
  const mineStars = a ? myRatings.find((r) => r.albumId === a.id)?.stars : undefined;
  const circleAvg = useMemo(() => {
    if (!friendScores) return null;
    const scores = [...friendScores.ratings.map((r) => r.stars), ...(mineStars != null ? [mineStars] : [])];
    return scores.length ? { avg: scores.reduce((s, x) => s + x, 0) / scores.length, n: scores.length } : null;
  }, [friendScores, mineStars]);

  // Track scores (yours, friends' averages, the best track) and which
  // track's slider is open.
  const trackScores = useCachedJson<TrackRatingsResponse>(state.activeScreen === 'rate' && state.currentAlbumId && me ? `/api/track-ratings?albumId=${encodeURIComponent(state.currentAlbumId)}` : null);
  const [openTrack, setOpenTrack] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  // Under the album: the rating form or the tracklist.
  const [tab, setTab] = useState<'rate' | 'tracks'>('rate');
  // Keep the beginning of the selected section visible when switching deep in the album.
  const albumReady = !!a;
  const switchRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const anchor = anchorRef.current, bar = switchRef.current;
    if (!anchor || !bar || state.activeScreen !== 'rate') return;
    const top = parseFloat(getComputedStyle(bar).top) || 0;
    const observer = new IntersectionObserver(([entry]) => {
      bar.classList.toggle('pinned47', entry.boundingClientRect.top <= top);
    }, { rootMargin: '-' + top + 'px 0px 0px 0px' });
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [state.activeScreen, state.currentAlbumId, albumReady]);
  const pickTab = (next: 'rate' | 'tracks') => {
    if (tab === next) return;
    setTab(next);
    const el = switchRef.current, anchor = anchorRef.current;
    if (!el || !anchor) return;
    const stick = parseFloat(getComputedStyle(el).top) || 0;
    const natural = anchor.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > natural - stick) window.scrollTo({ top: natural - stick, behavior: 'instant' });
  };
  const [text, setText] = useScopedState(JSON.stringify([me?.id, state.currentAlbumId, state.ratingDraftText]), state.ratingDraftText);
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);
  const ratingRef = useRef<HTMLElement>(null);
  const existing = myRatings.find((r) => r.albumId === state.currentAlbumId);
  const existingTagsKey = (existing?.tags ?? []).join(',');
  const ratingScope = JSON.stringify([me?.id, state.currentAlbumId, existing?.isPrivate]);
  const [privateRating, setPrivateRating] = useScopedState(ratingScope, ratingVisibility(existing));
  const [saveError, setSaveError] = useScopedState(ratingScope, false);
  const [tags, setTags] = useScopedState<string[]>(JSON.stringify([me?.id, state.currentAlbumId, existingTagsKey]), existing?.tags ?? []);
  // The first track's preview is looked up when the album opens, so the
  // big play button starts at once (other tracks: on hover / focus).
  const firstTrack = a?.tracklist[0];
  useEffect(() => {
    if (a && firstTrack) prefetchQueueTrack({ title: firstTrack, artist: a.artist, albumId: a.id, spotifyId: a.spotifyId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.id, firstTrack]);
  const toggleTag = (id: string) => {
    setTags((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= MAX_REVIEW_TAGS) { showToast(t('rate.tooManyTags')); return cur; }
      return [...cur, id];
    });
  };

  const chips = (
    <div className="chips">
      <span className="chip on">{t('rate.rateAnAlbum')}</span>
      <button className="chip" onClick={() => viewHistory('rate')}>{t('rate.historyChip')}</button>
    </div>
  );

  if (!a) {
    const failed = !!failedAlbumIds[state.currentAlbumId];
    if (!failed) return <>{chips}<Loading shape="detail" /></>;
    return <>{chips}<div className="tile empty"><p>{failed ? t('album.loadError') : t('album.loading')}</p>{failed && <button className="btn" onClick={() => ensureLiveAlbum(state.currentAlbumId)}>{t('crash.retry')}</button>}</div></>;
  }

  const ratingInfo = albumRatings[a.id];
  const val = state.ratingValue || 0;
  const isEditing = myRatings.some((r) => r.albumId === a.id);
  const cover = spotifyCovers[a.id] || a.cover;
  const trackQueue: QueueTrack[] = a.tracklist.map((tr) => ({ title: tr, artist: a.artist, cover, albumId: a.id, spotifyId: a.spotifyId }));
  const openSpotifyUrl = a.spotifyId ? `https://open.spotify.com/album/${a.spotifyId}` : null;
  const albumLoved = lovedItems.some((li) => li.type === 'album' && li.title === a.title && li.artist === a.artist);
  const savedForLater = laterItems.some((li) => li.type === 'album' && li.albumId === a.id);
  // prevHtml(): the preview line follows whichever track of this album is
  // loaded in the player; otherwise it invites a listen before scoring.
  const curIdx = currentTrack?.albumId === a.id ? a.tracklist.indexOf(currentTrack.title) : -1;
  const fmtT = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  const fmtDur = (ms: number | null | undefined) => (ms ? fmtT(Math.round(ms / 1000)) : '');

  const tracklist = a.tracklist.length ? (
    <div className="stack">
      {a.tracklist.map((tr, i) => {
        const isRowCurrent = currentTrack?.albumId === a.id && currentTrack?.title === tr;
        const isRowPlaying = isRowCurrent && playing;
        const trackSaved = laterItems.some((li) => li.type === 'track' && li.albumId === a.id && li.trackIndex === i);
        const ts = trackScores.data?.ready ? trackScores.data : null;
        const n = i + 1;
        return (
          <div key={`${i}-${tr}`} className="trw19">
          <div className={`row trk${isRowCurrent ? ' cur' : ''}`}>
            <button className="rowlink" data-pl={trackKey(trackQueue[i])} onClick={() => playQueue(trackQueue, i)} onPointerEnter={() => prefetchQueueTrack(trackQueue[i])} onFocus={() => prefetchQueueTrack(trackQueue[i])} aria-label={t('album.playPreviewOf', { title: tr })}>
              <span className="num" style={{ fontSize: 20, width: 24, opacity: 0.8 }}>{i + 1}</span>
              <span className="g"><b>{tr}</b>{ts?.best === n && <small className="bst19"><i className="ic ic-medal" aria-hidden="true" /> {t('track.best')}</small>}</span>
              {fmtDur(a.trackDurations?.[i]) && <small className="muted" style={{ fontWeight: 500 }}>{fmtDur(a.trackDurations?.[i])}</small>}
              <span className="ib ticn">{isRowPlaying ? <span className="eq"><b /><b /><b /></span> : <PlayIcon size={14} />}</span>
            </button>
            <button
              className={`ib love later${trackSaved ? ' on' : ''}`}
              aria-pressed={trackSaved}
              aria-label={trackSaved ? t('track.removeLater') : t('track.saveLater')}
              onClick={() => toggleLaterTrack(a.id, i, tr, a.artist, cover || null)}
            >
              <BookmarkIcon />
            </button>
            {ts && <TrackScoreButton mine={ts.mine[n] ?? null} friends={ts.friends[n] ?? null} open={openTrack === n} onToggle={() => setOpenTrack(openTrack === n ? null : n)} />}
          </div>
          {ts && openTrack === n && <TrackScoreEditor key={`${a.id}:${n}`} albumId={a.id} trackNumber={n} title={tr} mine={ts.mine[n] ?? null} onSaved={() => trackScores.reload()} />}
          </div>
        );
      })}
    </div>
  ) : (
    <p className="muted">{t('album.tracklistEmpty')}</p>
  );

  // "open in" Spotify, at the very end of both tabs.
  const spotifyLink = openSpotifyUrl ? (
    <a className="osp24" href={openSpotifyUrl} target="_blank" rel="noreferrer" aria-label={t('album.openInSpotify')}><span>{t('album.openIn')}</span><SpotifyLogo /><b>Spotify</b></a>
  ) : null;
  const shareModal = sharing && state.activeScreen === 'rate' ? <ShareAlbumModal album={{ id: a.id, title: a.title, artist: a.artist, cover: cover || null }} onClose={() => setSharing(false)} /> : null;

  return (
    <div className="alp17">
      {state.activeScreen === 'rate' && <ArtworkBackdrop image={cover} />}
      {shareModal}
      {chips}
      {/* The album in the middle: cover, artist and title centred, then the
          play button with the icon-only actions beside it. */}
      <div className="ah23">
        <CoverArt url={cover} fallbackLetter={a.artist[0] || '?'} className="cov" />
        <p className="ahr"><ArtistName name={a.artist} id={a.artistId} size={22} /></p>
        <h1 className="big" title={a.title}>{a.title}</h1>
        <p className="muted ahm">
          {[a.genre, a.year || null, a.tracklist.length ? `${a.tracklist.length} ${t('album.tracksCount')}` : null].filter(Boolean).join(' · ')}
        </p>
        <div className="aha">
          <button className={`ib love later${savedForLater ? ' on' : ''}`} aria-pressed={savedForLater} aria-label={savedForLater ? t('album.savedForLater') : t('album.listenLater')} title={savedForLater ? t('album.savedForLater') : t('album.listenLater')} onClick={() => toggleLaterAlbum(a.id, a.title, a.artist, cover || null)}>
            <BookmarkIcon />
          </button>
          <button className={`ib love${albumLoved ? ' on' : ''}`} aria-pressed={albumLoved} aria-label={albumLoved ? t('album.removeFromLoved') : t('album.addToLoved')} title={albumLoved ? t('album.removeFromLoved') : t('album.addToLoved')} aria-busy={lovePending('album', a.title, a.artist)} onClick={() => toggleLoved('album', a.title, a.artist, a.spotifyId ?? null, spotifyCovers[a.id] || a.cover || null)}>
            <HeartIcon />
          </button>
          {a.tracklist.length > 0 && <PreviewButton tracks={trackQueue} index={curIdx >= 0 ? curIdx : 0} size={72} />}
          <button className="ib love" aria-label={t('share.button')} title={t('share.button')} onClick={() => setSharing(true)}><ShareIcon /></button>
        </div>
        <div className="albumMeta101">
          {me && <button className="btn ghost music36-diary" onClick={() => openDiary(a.id)}>{t('diary.addFromAlbum')}</button>}
          {/* Only the numbers there are (no row of dashes on an album nobody rated). */}
          {(circleAvg || ratingInfo?.count) ? (
            <Phrase parts={[
              ...(circleAvg ? [[`★ ${fmt1(circleAvg.avg)}`, t('album.yourCircle')]] as [string, string][] : []),
              ...(ratingInfo?.count ? [[`★ ${fmt1(ratingInfo.avg)}`, t('album.everyoneCount', { n: ratingInfo.count })]] as [string, string][] : []),
            ]} />
          ) : null}
        </div>
        <button type="button" className={styles.heroRating} onClick={() => {
          pickTab('rate');
          requestAnimationFrame(() => { ratingRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); ratingRef.current?.focus({ preventScroll: true }); });
        }}>
          <span><i className="ic ic-star" aria-hidden="true" /> {t('rate.yourTake')}</span>
          <strong>{mineStars == null ? t('album.tabRate') : `${fmt1(mineStars)} / 5`}</strong>
        </button>
      </div>

      <div style={{ height: 1 }} ref={anchorRef} aria-hidden="true" />
      <div className="atp23" ref={switchRef}>
        <div className="btab14" role="tablist" aria-label={a.title} onKeyDown={event => activateHorizontalTab(event, true)}>
          <button id={`${panelId}-rate`} role="tab" aria-controls={panelId} tabIndex={tab === 'rate' ? 0 : -1} aria-selected={tab === 'rate'} className={tab === 'rate' ? 'on' : ''} onClick={() => pickTab('rate')}>{t('album.tabRate')}</button>
          <button id={`${panelId}-tracks`} role="tab" aria-controls={panelId} tabIndex={tab === 'tracks' ? 0 : -1} aria-selected={tab === 'tracks'} className={tab === 'tracks' ? 'on' : ''} onClick={() => pickTab('tracks')}>{t('album.tracklist')}</button>
        </div>
      </div>

      <div key={tab} className="asc23" id={panelId} role="tabpanel" aria-labelledby={`${panelId}-${tab}`}>

        {tab === 'tracks' ? (
          <div className="tile t-material58 material60dark">
            {a.tracklist.length > 0 && <p className="muted" style={{ fontWeight: 600, margin: '0 0 8px' }}>{t('album.tracklistHint')}</p>}
            <div>{tracklist}</div>
            {spotifyLink}
          </div>
        ) : (
        <div className="stack">
          <section className={styles.composer} ref={ratingRef} tabIndex={-1} aria-label={t('rate.rateAnAlbum')}>
            <header className={styles.heading}>
              <div><h2>{isEditing ? t('rate.changeRating') : t('rate.rateAnAlbum')}</h2><p>{mineStars != null ? `Saved · ${fmt1(mineStars)} / 5` : 'How did this album feel?'}</p></div>
            </header>
            <RatingControl value={val} onChange={setRatingValue} disabled={posting} />
            <details className={styles.review}>
              <summary>{t('rate.reviewLabel')} <span>{text.length ? `${text.length} / 2000` : 'optional'}</span></summary>
              <label className="sr" htmlFor={`${panelId}-review`}>{t('rate.reviewLabel')}</label>
              <textarea id={`${panelId}-review`} maxLength={2000} placeholder={t('rate.reviewPlaceholder')} value={text} disabled={posting} onChange={(e) => setText(e.target.value)} />
              <small>{text.length} / 2000</small>
            </details>
            <details className={styles.tags}>
              <summary>{t('rate.tagsLabel')} <span>{t('rate.tagsCount', { n: tags.length, max: MAX_REVIEW_TAGS })}</span></summary>
              <div className="tagrow">
                {REVIEW_TAG_ORDER.map((id) => (
                  <button type="button" key={id} className={`chip${tags.includes(id) ? ' on' : ''}`} aria-pressed={tags.includes(id)} disabled={posting} onClick={() => toggleTag(id)}>{t(REVIEW_TAG_LABEL_KEY[id])}</button>
                ))}
              </div>
            </details>
            <fieldset className={styles.visibility} disabled={posting}>
              <legend>Visibility</legend>
              <label><input type="radio" name={`${panelId}-visibility`} checked={!privateRating} onChange={() => setPrivateRating(false)} /> Public</label>
              <label><input type="radio" name={`${panelId}-visibility`} checked={privateRating} onChange={() => setPrivateRating(true)} /> Private</label>
            </fieldset>
            {saveError && <p role="alert" className={styles.error}>Couldn’t save your rating. Please try again.</p>}
            <button type="button" className={`btn ${styles.save}`} disabled={posting || val <= 0} aria-busy={posting} onClick={async () => {
              if (postingRef.current || val <= 0) return;
              postingRef.current = true;
              setPosting(true);
              setSaveError(false);
              try { if (!await publishRating(a.id, val, text.trim(), tags, privateRating)) setSaveError(true); }
              catch { setSaveError(true); }
              finally { postingRef.current = false; setPosting(false); }
            }}>{posting ? 'Saving…' : privateRating ? 'save private rating' : isEditing ? t('rate.save') : t('rate.publish')}</button>
            {val <= 0 && <small className={styles.helper}>{t('rate.pickToPost')}</small>}
          </section>
          {spotifyLink}
        </div>
        )}

      <div className="sec">
        {/* Friends who rated: after the album itself. */}
        <FriendsWhoRated data={friendScores} />
      </div>

      <div className="sec">
        <h2>{t('album.reviews')}</h2>
        <AlbumReviews albumId={a.id} refreshToken={reviewsVersion} />
      </div>
      </div>
    </div>
  );
}
