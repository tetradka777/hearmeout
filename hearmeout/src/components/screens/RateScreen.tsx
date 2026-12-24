'use client';
import { Loading } from '../ui/Loading';
import { useScopedState } from '@/lib/useScopedState';

import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlbumShareSlot } from '../redesign/AlbumShareSlot';
import { ArtworkBackdrop } from '../ui/ArtworkBackdrop';
import { ArtistName } from '../ui/ArtistName';
import { fmt1 } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Album, Device } from '@/lib/types';
import { CoverArt } from '../ui/CoverArt';
import { HeartIcon, PlayIcon, ShareIcon, SpotifyLogo } from '../ui/Icons';
import { ShareAlbumModal } from '../ShareAlbumModal';
import { StarSlider } from '../redesign/Stars';
import { ShelfAlbumButton } from '../Shelf';
import { PreviewButton } from '../redesign/PreviewButton';
import type { QueueTrack } from '@/lib/PlayerContext';
import { usePlayer, prefetchQueueTrack, trackKey } from '@/lib/PlayerContext';
import { albumFriendsUrl, useAlbumJson } from '@/lib/useAlbumJson';
import { AlbumReviews } from '../AlbumReviews';
import { TrackScoreButton, TrackScoreEditor } from '../TrackScore';
import { useCachedJson } from '@/lib/cachedJson';
import { albumById } from '@/lib/catalogIndex';
import type { TrackRatingsResponse } from '@/app/api/track-ratings/route';
import { PersonCards } from '../ui/Visual';
import { REVIEW_TAG_ORDER, REVIEW_TAG_LABEL_KEY, MAX_REVIEW_TAGS } from '@/lib/reviewTags';

type FriendRating = { id: string; name: string; avatarUrl: string | null; stars: number };

// "Friends who rated" (spec 6.2): which of the viewer's friends rated this
// exact album.
function FriendsWhoRated({ data }: { data: { ratings: { userId: string; stars: number }[] } | null }) {
  const { t, me, viewFriend } = useApp();
  const hasFriends = !!me?.friends.length;

  if (!data || !hasFriends || !data.ratings.length) return null;
  const rows: FriendRating[] = !data ? [] : data.ratings.map((r) => {
    const f = me!.friends.find((x) => x.id === r.userId);
    return { id: r.userId, name: f?.name || '?', avatarUrl: f?.avatarUrl ?? null, stars: r.stars };
  });

  return (
    <div className="album15-friendlist">
      <h2>{t('album.friendsWhoRated')}</h2>
      {rows.length ? (
        <PersonCards people={rows.map((r) => ({ id: r.id, name: r.name, avatarUrl: r.avatarUrl, value: `★ ${fmt1(r.stars)}`, onClick: () => viewFriend(r.id) }))} />
      ) : (
        <p className="muted">{t('album.friendsWhoRatedEmpty')}</p>
      )}
    </div>
  );
}

// Album detail and full-screen editor share the same state and cached album.
export function RateScreen({ device: _device }: { device: Device }) {
  const panelId = useId();
  const shareSlot = useContext(AlbumShareSlot);
  const {
    state, t, albums, liveAlbums, failedAlbumIds, albumRatings, myRatings, ratingsStatus, retryRatings, spotifyCovers,
    reviewsVersion, ensureLiveAlbum, lovedItems, lovePending, toggleLoved, me,
    setRatingValue, setRatingDraftText, publishRating, showToast, viewHistory, openAlbumRating, goBack,
  } = useApp();
  const { playQueue, currentTrack, playing } = usePlayer();

  const isEditor = state.activeScreen === 'albumRating';
  const staticMatch = albumById(albums, state.currentAlbumId);
  const enriched = liveAlbums[state.currentAlbumId];
  const storedRating = myRatings.find(r => r.albumId === state.currentAlbumId);
  // A saved score remains editable even if the provider cannot supply artwork.
  const fallback: Album | undefined = isEditor && storedRating && failedAlbumIds[state.currentAlbumId] ? {
    id: state.currentAlbumId, title: t('album.metadataUnavailable'), artist: '', year: 0, genre: '', genreBucket: '', tracklist: [],
  } : undefined;
  const a = enriched || staticMatch || fallback;

  useEffect(() => {
    if ((state.activeScreen === 'rate' || state.activeScreen === 'albumRating') && !enriched) ensureLiveAlbum(state.currentAlbumId, staticMatch?.spotifyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.activeScreen, state.currentAlbumId, enriched]);

  // "your circle": your score plus friends' visible ones (server-side; the
  // same cached answer as "friends who rated").
  const friendsResponse = useAlbumJson<{ ratings: { userId: string; stars: number }[] }>(a && me && state.activeScreen === 'rate' ? albumFriendsUrl(a.id) : null, reviewsVersion);
  const friendScores = Array.isArray(friendsResponse?.ratings) && friendsResponse.ratings.every(r => r && typeof r.userId === 'string' && Number.isFinite(r.stars)) ? friendsResponse : null;
  const mineStars = a ? myRatings.find((r) => r.albumId === a.id)?.stars : undefined;
  const circleAvg = useMemo(() => {
    if (!friendScores) return null;
    const scores = [...friendScores.ratings.map((r) => r.stars), ...(mineStars != null ? [mineStars] : [])];
    return scores.length ? { avg: scores.reduce((s, x) => s + x, 0) / scores.length, n: scores.length } : null;
  }, [friendScores, mineStars]);

  // Track scores (yours, friends' averages, the best track) and which
  // track's slider is open.
  const albumScope = JSON.stringify([me?.id, state.currentAlbumId]);
  const [tracksOpen, setTracksOpen] = useScopedState(albumScope, false);
  const trackScores = useCachedJson<TrackRatingsResponse>(tracksOpen && state.activeScreen === 'rate' && state.currentAlbumId && me ? `/api/track-ratings?albumId=${encodeURIComponent(state.currentAlbumId)}` : null);
  const [openTrack, setOpenTrack] = useScopedState<number | null>(albumScope, null);
  const [sharing, setSharing] = useScopedState(isEditor || state.activeScreen !== 'rate' ? null : albumScope, false);
  const text = state.ratingDraftText;
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);
  const existing = storedRating;
  const existingTagsKey = (existing?.tags ?? []).join(',');
  const ratingScope = JSON.stringify([me?.id, state.currentAlbumId, existing?.isPrivate, existing?.reviewVisibility]);
  const [reviewVisibility, setReviewVisibility] = useScopedState<'public' | 'friends'>(ratingScope, existing?.reviewVisibility ?? (existing?.isPrivate || (existing && !me?.publicReviews) ? 'friends' : 'public'));
  const [publishLegacy, setPublishLegacy] = useScopedState(ratingScope, false);
  const [saveError, setSaveError] = useScopedState(ratingScope, false);
  const [tags, setTags] = useScopedState<string[]>(JSON.stringify([me?.id, state.currentAlbumId, existingTagsKey]), existing?.tags ?? []);
  // The first track's preview is looked up when the album opens, so the
  // big play button starts at once (other tracks: on hover / focus).
  const firstTrack = a?.tracklist[0];
  useEffect(() => {
    if (state.activeScreen === 'rate' && a && firstTrack) prefetchQueueTrack({ title: firstTrack, artist: a.artist, albumId: a.id, spotifyId: a.spotifyId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.id, firstTrack, state.activeScreen]);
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

  const isEditing = !!storedRating;
  const editorHeader = (
    <header className="rating15header">
      <button type="button" className="rating15back" aria-label={t('rate.editBack')} onClick={() => goBack('rate')} disabled={posting}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      <span>{isEditing ? t('rate.changeRating') : t('album.tabRate')}</span>
      <span className="rating15spacer" aria-hidden="true" />
    </header>
  );

  if (isEditor && ratingsStatus !== 'ready') return <article className="rating15page">
    {editorHeader}
    {ratingsStatus === 'pending' ? <Loading shape="detail" /> : (
      <div className="recovery14-inline">
        <p role="alert">{t('generic.loadError')}</p>
        <button className="btn" onClick={retryRatings}>{t('crash.retry')}</button>
      </div>
    )}
  </article>;

  if (!a) {
    const failed = !!failedAlbumIds[state.currentAlbumId];
    const content = failed ? (
      <div className="recovery14-inline" role="status">
        <span className="recovery14-inline-mark" aria-hidden="true" />
        <h2>{t('album.metadataUnavailable')}</h2>
        <p>{t('album.loadError')}</p>
        <button className="btn" onClick={() => ensureLiveAlbum(state.currentAlbumId)}>{t('crash.retry')}</button>
      </div>
    ) : <Loading shape="detail" />;
    return isEditor ? <article className="rating15page">{editorHeader}{content}</article> : <>{chips}{content}</>;
  }

  const ratingInfo = albumRatings[a.id];
  const val = state.ratingValue || 0;

  const cover = spotifyCovers[a.id] || a.cover;
  const trackQueue: QueueTrack[] = a.tracklist.map((tr) => ({ title: tr, artist: a.artist, cover, albumId: a.id, spotifyId: a.spotifyId }));
  const openSpotifyUrl = a.spotifyId ? `https://open.spotify.com/album/${a.spotifyId}` : null;
  const albumLoved = lovedItems.some((li) => li.type === 'album' && li.title === a.title && li.artist === a.artist);
  // prevHtml(): the preview line follows whichever track of this album is
  // loaded in the player; otherwise it invites a listen before scoring.
  const curIdx = currentTrack?.albumId === a.id ? a.tracklist.indexOf(currentTrack.title) : -1;
  const fmtT = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  const fmtDur = (ms: number | null | undefined) => (ms ? fmtT(Math.round(ms / 1000)) : '');

  const tracklist = state.activeScreen === 'rate' && tracksOpen ? (a.tracklist.length ? (
    <div className="stack">
      {a.tracklist.map((tr, i) => {
        const isRowCurrent = currentTrack?.albumId === a.id && currentTrack?.title === tr;
        const isRowPlaying = isRowCurrent && playing;
        const trackLoved = lovedItems.some(li=>li.type==='track' && li.title===tr && li.artist===a.artist);
        const ts = trackScores.data?.ready && trackScores.data.mine && trackScores.data.friends ? trackScores.data : null;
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

            {me && <button type="button" className={`ib love${trackLoved?' on':''}`} aria-pressed={trackLoved} aria-busy={lovePending('track',tr,a.artist)} aria-label={trackLoved?t('album.removeFromLoved'):t('album.addToLoved')} onClick={()=>toggleLoved('track',tr,a.artist,null,cover||null)}><HeartIcon /></button>}
            {ts && <TrackScoreButton mine={ts.mine[n] ?? null} friends={ts.friends[n] ?? null} open={openTrack === n} onToggle={() => setOpenTrack(openTrack === n ? null : n)} />}
          </div>
          {ts && openTrack === n && <TrackScoreEditor key={`${a.id}:${n}`} albumId={a.id} trackNumber={n} title={tr} mine={ts.mine[n] ?? null} onSaved={() => trackScores.reload()} />}
          </div>
        );
      })}
    </div>
  ) : (
    <p className="muted">{t('album.tracklistEmpty')}</p>
  )) : null;

  const durationKnown = a.trackDurations?.length === a.tracklist.length && a.trackDurations?.every(ms => typeof ms === 'number' && ms > 0);
  const duration = durationKnown ? Math.round((a.trackDurations || []).reduce<number>((sum, ms) => sum + (ms || 0), 0) / 60000) : 0;
  const shareModal = sharing && state.activeScreen === 'rate' ? <ShareAlbumModal album={{ id: a.id, title: a.title, artist: a.artist, cover: cover || null }} onClose={() => setSharing(false)} /> : null;
  const backdrop = (state.activeScreen === 'rate' || isEditor) && <ArtworkBackdrop image={cover} />;

  if (isEditor) return <>
    {backdrop}
    <article className="rating15page">
      {editorHeader}
      <div className="rating15body">
        <div className="rating15record">
          <CoverArt url={cover} fallbackLetter={a.artist[0] || '?'} className="cov" px={88} />
          <div><h1>{a.title}</h1>{a.artist && <p>{a.artist}{a.year ? ' · ' + a.year : ''}</p>}</div>
        </div>
        <section className="rating15score" aria-label={t('rate.yourRating')}>
          <p className="rating15eyebrow">{t('rate.yourRating')}</p>
          <small className="rating15public">{t('rate.scorePublic')}</small>
          <div className="rating15number"><output aria-hidden="true">{val > 0 ? fmt1(val) : '–'}</output><span> / 5</span></div>
          <StarSlider value={val} onChange={setRatingValue} size={42} onDark disabled={posting} />

        </section>
        <section className="rating15review">
          <label htmlFor={panelId + '-review'}>{t('rate.reviewShort')} <span>{t('rate.optional')}</span></label>
          <textarea id={panelId + '-review'} maxLength={2000} placeholder={t('rate.reviewPrompt')} value={text} disabled={posting} onChange={e => setRatingDraftText(e.target.value)} />
          {text.length > 0 && <small>{text.length} / 2000</small>}
        </section>
        <details className="rating15tags">
          <summary>{t('rate.tagsLabel')} <span>{tags.length > 0 ? t('rate.tagsSelected', { n: tags.length }) : t('rate.addTags')}</span><i className="ic ic-chev" aria-hidden="true" /></summary>
          <div className="tagrow">
            {REVIEW_TAG_ORDER.map(id => <button type="button" key={id} className={'chip' + (tags.includes(id) ? ' on' : '')} aria-pressed={tags.includes(id)} disabled={posting} onClick={() => toggleTag(id)}>{t(REVIEW_TAG_LABEL_KEY[id])}</button>)}
          </div>
        </details>
        <div className="rating25audience-shell" data-open={!!text.trim() || tags.length > 0} inert={!text.trim() && tags.length === 0} aria-hidden={!text.trim() && tags.length === 0}>
          <div className="rating25audience-clip"><section className="rating15audience">
          <p className="rating15eyebrow">{t('rate.reviewAudience')}</p>
          <div className="tagrow" role="group" aria-label={t('rate.reviewAudience')}>
            <button type="button" className={'chip' + (reviewVisibility==='public'?' on':'')} aria-pressed={reviewVisibility==='public'} disabled={posting} onClick={()=>setReviewVisibility('public')}>{t('rate.reviewPublic')}</button>
            <button type="button" className={'chip' + (reviewVisibility==='friends'?' on':'')} aria-pressed={reviewVisibility==='friends'} disabled={posting} onClick={()=>setReviewVisibility('friends')}>{t('rate.reviewFriends')}</button>
          </div>
        </section></div></div>
        {existing?.isPrivate && <label className="rating15private">
          <span>{t('rate.legacyPublish')}</span>
          <input type="checkbox" checked={publishLegacy} disabled={posting} onChange={e=>setPublishLegacy(e.target.checked)} />
          <span className="rating15switch" aria-hidden="true" />
        </label>}
      </div>
      <footer className="rating15footer">
        {saveError && <p role="alert">{t('rate.saveFailed')}</p>}
        <button type="button" disabled={posting || val <= 0 || (!!existing?.isPrivate && !publishLegacy)} aria-busy={posting} className="rating15save" onClick={async () => {
          if (postingRef.current || val <= 0 || (existing?.isPrivate && !publishLegacy)) return;
          postingRef.current = true;
          setPosting(true); setSaveError(false);
          try {
            if (!await publishRating(a.id, val, text.trim(), tags, reviewVisibility, publishLegacy)) { setSaveError(true); return; }
            const query = new URLSearchParams(location.search);
            if (query.get('screen') === 'albumRating' && query.get('id') === a.id) goBack('rate');
          } catch { setSaveError(true); }
          finally { postingRef.current = false; setPosting(false); }
        }}>{posting ? t('rate.saving') : isEditing ? t('rate.save') : t('rate.saveRating')}</button>
      </footer>
    </article>
  </>;

  return (
    <article className="album15 alp17">
      {backdrop}
      {shareModal}
      {shareSlot && state.activeScreen === 'rate' && createPortal(<button type="button" className="album15-sharetop" aria-label={t('share.button')} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setSharing(true); }}><ShareIcon /></button>, shareSlot)}
      <header className="album15-hero">
        <div className="album15-cover">
          <CoverArt url={cover} fallbackLetter={a.artist[0] || '?'} className="cov" px={300} />
          {a.tracklist.length > 0 && <div className="album15-play"><PreviewButton tracks={trackQueue} index={curIdx >= 0 ? curIdx : 0} size={48} /></div>}
        </div>
        <div className="album15-identity">
          <h1 title={a.title}>{a.title}</h1>
          <p className="album15-artist"><ArtistName name={a.artist} id={a.artistId} noAvatar /></p>
          <p className="album15-meta">{[t('album.albumType'), a.year || null, a.genre || null].filter(Boolean).join(' · ')}</p>
          <div className="album15-actions">
            {me && <ShelfAlbumButton albumId={a.id} title={a.title} />}
            <button type="button" className={'album15-icon' + (albumLoved ? ' on' : '')} aria-pressed={albumLoved} aria-label={albumLoved ? t('album.removeFromLoved') : t('album.addToLoved')} aria-busy={lovePending('album', a.title, a.artist)} onClick={() => toggleLoved('album', a.title, a.artist, a.spotifyId ?? null, cover || null)}><HeartIcon /></button>
            <button type="button" className="album15-icon album15-shareinline" aria-label={t('share.button')} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setSharing(true); }}><ShareIcon /></button>
          </div>
        </div>
      </header>
      <div className="album15-info">
        <button className="album15-trackbutton" type="button" aria-expanded={tracksOpen} aria-controls={panelId + '-tracks'} onClick={() => setTracksOpen(v => !v)}>
          <span>{a.tracklist.length ? a.tracklist.length + ' ' + t('album.tracksCount') : t('album.tracklist')}{duration ? ' · ' + duration + ' min' : ''}</span><i className="ic ic-chev" aria-hidden="true" />
        </button>
        {openSpotifyUrl && <a className="album15-spotify" href={openSpotifyUrl} target="_blank" rel="noreferrer" aria-label={t('album.openInSpotify')}><SpotifyLogo /></a>}
      </div>
      <section id={panelId + '-tracks'} className="album15-tracklist" aria-label={t('album.tracklist')} hidden={!tracksOpen}>
        {tracksOpen && (trackScores.failed || trackScores.data?.ready === false) && <div className="track16-unavailable" role="status"><span>{t('track.scoresUnavailable')}</span><button className="btn ghost" onClick={trackScores.reload}>{t('crash.retry')}</button></div>}
        {tracklist}
      </section>
      <section className="album15-reviews">
        <div className="album15-reviewhead">
          <div>
            <h2>{t('album.reviews')}</h2>
            <p>{ratingInfo?.count ? <><b>★ {fmt1(ratingInfo.avg)}</b> · {ratingInfo.count} {t('profile.tabRatings')}</> : t('album.noRatings')}</p>
          </div>
          <button type="button" className="album15-rate" aria-label={t('album.rateAria')} onClick={() => openAlbumRating(a.id)}><span aria-hidden="true">+</span> {t('album.tabRate')}</button>
        </div>
        {(mineStars != null || circleAvg) && <div className="album15-mine">{mineStars != null && <span>{t('rate.yourRating')} <b>★ {fmt1(mineStars)}</b>{existing?.isPrivate ? ' · ' + t('rate.privateLabel') : ''}</span>}{circleAvg && <span>{t('album.yourCircle')} <b>★ {fmt1(circleAvg.avg)}</b></span>}</div>}
        <AlbumReviews albumId={a.id} refreshToken={reviewsVersion} />
      </section>
      <section className="album15-friends">
        <FriendsWhoRated data={friendScores} />
      </section>
      <button className="album15-history" type="button" onClick={() => viewHistory('rate')}>{t('rate.historyChip')} <i className="ic ic-chev" aria-hidden="true" /></button>
    </article>
  );
}
