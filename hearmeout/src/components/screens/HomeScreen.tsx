'use client';
import { Loading } from '../ui/Loading';
import { useContext } from 'react';
import { ConcertRequest } from '../redesign/CreateSheet';
import dynamic from 'next/dynamic';
import { Ticker } from '../redesign/Ticker';
import { tapFeedback } from '@/lib/tapFeedback';
import { DeferredSection } from '../DeferredSection';
import { MyConcerts } from '../MyConcerts';
import { ConcertsFeed } from '../ConcertsFeed';
import { ActiveSwapCard } from '../AlbumSwapCards';
import { ChristmasSection } from '../ChristmasSection';

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { blurStyle, useImageMaterial } from '@/lib/imageColor';
import { useTabRail } from '@/lib/useTabRail';
import { ArtistAvatar, ArtistName } from '../ui/ArtistName';
import { AlbumShelfCard, CardWho, DarkCard, ReviewCard, Shelf } from '../ui/SuperCards';
import { SocialBar } from '../ui/Social';
import { socialKey } from '@/lib/socialClient';
import { fmt1 } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Device, FeedEvent, FeedResponse, RecapData } from '@/lib/types';
import { CoverArt } from '../ui/CoverArt';
import { formatRelative } from '@/lib/format';
import { MascotIcon } from '../redesign/icons';
import { CompassSearchIcon } from '../ui/Icons';
import { MATCH_FRIEND_EVENT } from '@/lib/uiEvents';
import { toLocale, quoted, type Language, type TranslationKey } from '@/lib/i18n';
import { completedWeekRange, isoWeekNumber } from '@/lib/weeks';
import { useCachedJson } from '@/lib/cachedJson';
import { DEMO_PROFILES } from '@/lib/demoAccounts';
import { RECAP_SEEN_EVENT, recapSeenWeek } from '@/lib/recapSeen';
import { yearRecapOpen, yearRecapYear } from '@/lib/yearRecap';
import { ratingStreak, recentRatingDays } from '@/lib/streak';
import { ImportNudge } from '../ConnectionBlocks';
import { RateQueueCard, RateQueueModal, useRateQueue } from '../RateQueue';
import { AddFriendCard, FriendPlayerCard } from '../FriendPlayerCard';
import { OnRepeatSection } from '../OnRepeatSection';
import { showListeningDay, listeningDayLabel } from '@/lib/homePresentation';
import { HomeContinuation } from '../HomeContinuation';
import { FriendsPicksCard } from '../FriendsPicksCard';
import { PROFILE_TAB_EVENT } from '@/lib/uiEvents';
import { CoverWall } from '../ui/Visual';
import { useAlbum, useAlbums } from '@/lib/useAlbum';

// Home (prototype rev 8–11, redesign/v7): the hot take and the week's recap
// card on top, friends' activity as compact rows in one tile, friends with
// their match, your day so far beside "rate what you played", and what's
// trending among your friends. Real data from /api/feed and the recaps;
// album/track metadata resolved client-side like the rest of the app.

// A recap needs this many plays; below it the card says so instead.
const RECAP_MIN_TRACKS = 10;
// Feed rows shown (the account owner asked for at most two).
const FEED_ROWS = 2;

function HeroTile() {
  const { t, feed, showScreen } = useApp();
  const openMatchWith = (friendId: string) => { showScreen('match'); window.dispatchEvent(new CustomEvent(MATCH_FRIEND_EVENT, { detail: friendId })); };
  const hero = feed?.hero || null;
  const album = useAlbum(hero?.albumId || null);

  // No hot take this week: the block isn't shown at all.
  if (!hero || !album) return null;

  return (
    <section className="tile t-ink hero glow s3">
      <span className="pill">{t('home.heroSticker')}</span>
      <h1>{t('home.heroHeadline', { friend: hero.friend.name, album: album.title, theirScore: fmt1(hero.theirs), mine: fmt1(hero.mine) })}</h1>
      <div className="duel">
        <div className="bub b-ac"><span className="num">{fmt1(hero.mine)}</span><span className="w">{t('friend.you')}</span></div>
        <div className="bub b-pop r"><span className="num">{fmt1(hero.theirs)}</span><span className="w">{hero.friend.name}</span></div>
      </div>
      <div className="acts">
        <button className="btn lg" data-action61="primary" onClick={() => openMatchWith(hero.friend.id)}>{t('home.compareWith', { friend: hero.friend.name })}</button>
      </div>
    </section>
  );
}

// ----- Recap card (rev 8): new → one line once opened; too little → says so -----

function RecapCard({ r, week }: { r: RecapData | undefined; week: number }) {
  const { t, openRecap } = useApp();
  const { style, pending } = useImageMaterial(r && r.trackCount >= RECAP_MIN_TRACKS ? r.topAlbum?.cover : null, true, 'blur');
  const recapWeek = r?.range.start ? isoWeekNumber(new Date(r.range.start)) : week;
  const eyebrow = t('recapTeaser.weekEyebrow', { n: recapWeek });
  if (!r || r.trackCount === 0) return null;
  if (r.trackCount < RECAP_MIN_TRACKS) {
    return (
      <div className="tile t-soft2 rc empty recap50empty" role="group">
        <span className="empty50icon"><i className="ic ic-note" aria-hidden="true" /></span>
        <span>{eyebrow}</span>
        <h3 style={{ margin: 0 }}>{t('home.rcLowTitle')}</h3>
        <p className="muted" style={{ fontWeight: 600, margin: 0 }}>{t('home.rcLowSub', { min: RECAP_MIN_TRACKS, n: r.trackCount })}</p>
        <div style={{ width: '100%' }}>
          <div className="rc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={RECAP_MIN_TRACKS} aria-valuenow={r.trackCount}>
            <i style={{ width: `${Math.round((r.trackCount / RECAP_MIN_TRACKS) * 100)}%` }} />
          </div>
        </div>
      </div>
    );
  }
  const album = r?.topAlbum;
  const artist = r?.topArtists[0];
  const song = r?.topSongs[0];
  return (
    <button className="tile t-material58 recap25" style={{ ...style, ...blurStyle(album?.cover, 390) }} data-material-pending={pending || undefined} onClick={() => openRecap('me', 'week')}>
      <span className="recap25head"><b>{eyebrow}</b><i className="ic ic-chev" aria-hidden="true" /></span>
      <span className="recap25images" aria-hidden="true">
        <CoverArt url={album?.cover ?? undefined} fallbackLetter="?" className="cov" px={120} />
        {artist ? <ArtistAvatar name={artist.name} id={artist.id} size={100} /> : <span className="aav">?</span>}
        <CoverArt url={song?.cover ?? undefined} fallbackLetter="?" className="cov" px={120} />
      </span>
      <span className="recap33footer">{r && <span className="recap28discovery">{t('home.recapDiscoveries', { n: r.newArtists })}</span>}
      <span className="recap25count">{r ? r.trackCount : '–'} {t('recap.tracksL')}</span></span>
    </button>
  );
}

// ----- Friends' activity (rev 11): one row per event in a single tile -----

function minutesLabel(min: number, t: (k: 'unit.h' | 'unit.m') => string): string {
  return min >= 60 ? `${Math.floor(min / 60)}${t('unit.h')}${String(min % 60).padStart(2, '0')}` : `${min}${t('unit.m')}`;
}

// When something happened, the way a friend would say it: "this evening"
// for today, "yesterday" and so on after that.
function whenLabel(at: string, language: Language, t: (k: TranslationKey) => string): string {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() !== now.toDateString()) return formatRelative(at, language);
  const h = d.getHours();
  return t(h < 5 ? 'feed.whenNight' : h < 12 ? 'feed.whenMorning' : h < 18 ? 'feed.whenDay' : 'feed.whenEvening');
}

// One event as a dark card (after Superfan): who and when, the track or
// album large, a line about it, the details, and the cover on the right.
function FeedRow({ event }: { event: FeedEvent }) {
  const { t, language, myRatings, openAlbum, spotifyCovers, me, viewFriend } = useApp();
  const album = useAlbum(event.albumId);
  const cover = (album && (spotifyCovers[album.id] || album.cover)) || (event.type !== 'rating_review' ? event.cover : null) || undefined;
  const open = event.albumId ? () => openAlbum(event.albumId!) : undefined;
  const when = whenLabel(event.at, language, t);

  let who: { id?: string; name: string; avatarUrl: string | null } = { name: t('friend.you'), avatarUrl: me?.avatarUrl ?? null };
  let title = '';
  let sub = '';
  let meta: ReactNode = null;
  let right: ReactNode = null;
  if (event.type === 'session') {
    title = t('home.sessionTitle', { time: minutesLabel(event.minutes, t) });
    meta = t('home.sessionSub', { artists: event.artists, tracks: event.plays });
  } else if (event.type === 'first_play') {
    who = event.user;
    title = event.trackTitle;
    sub = t('home.firstPlayTag');
    meta = <><ArtistName name={event.artist} id={album?.artistId} size={16} />{album ? <span>&nbsp;· {album.title}</span> : null}</>;
  } else {
    if (!album) return null;
    who = event.user;
    title = album.title;
    const mine = myRatings.find((r) => r.albumId === event.albumId)?.stars;
    const diff = mine != null ? Math.abs(mine - event.stars) : null;
    sub = diff != null && diff >= 2 ? t('home.hotTake') : diff != null && diff <= 0.5 ? t('home.sameAsYou') : '';
    meta = <ArtistName name={album.artist} id={album.artistId} size={16} />;
    right = <>★ {fmt1(event.stars)}</>;
  }
  const openWho = 'id' in who && who.id && who.id !== me?.id ? () => viewFriend(who.id!) : undefined;
  // What comments and reactions on this card attach to (lib/social).
  const ownerId = event.type === 'session' ? me?.id : event.user.id;
  const target = !ownerId || !event.albumId ? null
    : event.type === 'rating_review' ? socialKey.review(ownerId, event.albumId)
    : socialKey.play(ownerId, event.albumId, event.at);
  return (
    <DarkCard
      cover={cover}
      head={<CardWho user={who} when={when} onClick={openWho} />}
      onOpen={open}
      openText
      className="rvc15 fdc15 feed61card"
      footLeft={<SocialBar target={target} title={title} />}
      aside={cover ? (
        <button className="cvb" onClick={open} aria-label={title} tabIndex={-1}>
          <CoverArt url={cover} fallbackLetter={title[0] || '?'} className="cov" px={300} style={{ width: '100%', aspectRatio: '1' }} />
        </button>
      ) : undefined}
      extra={event.type === 'rating_review' && event.review ? <p className="q13 clamp">{quoted(language, event.review)}</p> : undefined}
    >
      {open ? <button className="ft15" onClick={open} aria-label={title}><span>{title}</span></button> : <h3 className="ft15"><span>{title}</span></h3>}
      {(right || sub) && <p className="s15">{right}{right && sub ? ' · ' : ''}{sub}</p>}
      {meta && <p className="m15">{meta}</p>}
    </DarkCard>
  );
}

type FeedFilter = 'all' | 'first_play' | 'rating_review' | 'session';

function FeedSection() {
  const { t, language, feed, feedFailed } = useApp();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const heading = t('home.feedTitle');
  const tail = heading.lastIndexOf(' ') + 1;
  const events = feed?.events || [];
  const filtered = filter === 'all' ? events : events.filter((e) => e.type === filter);
  const today = new Date().toLocaleDateString(toLocale(language), { weekday: 'short', day: '2-digit', month: 'short' });
  const chip = (f: FeedFilter, label: string) => <button className={`chip${filter === f ? ' on' : ''}`} data-action61="quiet" aria-pressed={filter === f} onClick={() => setFilter(f)}>{label}</button>;

  if (!feed && feedFailed) return <div role="status">{t("generic.loadError")} <button className="btn" onClick={() => window.dispatchEvent(new Event("hmo:retry-feed"))}>{t("crash.retry")}</button></div>;
  if (feed && !events.length) return null;
  return (
    <section className="sec feed61" aria-label={heading}>
      <h2 className="feed34heading">{heading.slice(0, tail)}<span>{heading.slice(tail)}</span></h2>
      <p className="feed61date">{t('home.feedLive', { date: today }).toLowerCase()}</p>
      <div className="chips" role="group" aria-label={t('home.feedTitle')}>
        {chip('all', t('home.filterAll'))}
        {chip('first_play', t('home.filterFirstPlays'))}
        {chip('rating_review', t('home.filterRated'))}
        {chip('session', t('home.filterSession'))}
      </div>
      {!feed ? <div className="stack fd13s"><Loading shape="activity" /></div> : filtered.length ? <div className="stack fd13s">{filtered.slice(0, FEED_ROWS).map((e, i) => <FeedRow key={i} event={e} />)}</div> : (
        <div className="tile empty"><MascotIcon /><p className="muted">{t('home.feedEmpty')}</p></div>
      )}
    </section>
  );
}

// ----- Friends: a row of cards you swipe through -----

function FriendsList() {
  const { t, me, showScreen } = useApp();
  const demo = !!me && me.friends.length === 0;
  const people = demo ? DEMO_PROFILES : (me?.friends ?? []);
  if (!me) return null;
  const openFriendsTab = () => { showScreen('profile'); window.dispatchEvent(new CustomEvent(PROFILE_TAB_EVENT, { detail: 'friends' })); };
  return (
    <div className="sec">
      <div className="hd10">
        <h2 style={{ margin: 0 }}>{t('home.friendsHeader')}</h2>
        <button className="btn ghost" onClick={openFriendsTab}>{t('home.addFriendsBtn')}</button>
      </div>
      {demo && (
        <div className="tile t-ac" style={{ margin: '12px 0 14px', display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div>
            <h3>{t('friends.inviteBannerTitle')}</h3>
          </div>
          <button className="btn" onClick={openFriendsTab}>{t('friends.inviteBannerBtn')}</button>
        </div>
      )}
      <div className="hrow fr13row" style={{ marginTop: 12 }}>
        {people.map((f) => <FriendPlayerCard key={f.id} user={f} demo={demo} />)}
        <AddFriendCard />
      </div>
    </div>
  );
}

// ----- Your day so far + rate what you played (two columns) -----

// Today's plays as three figures and the covers of what you played most,
// with the busiest hour and the track on repeat under them.
function DayTile() {
  const { me, t, language, feed, ensureRecap, recapCache, openAlbum } = useApp();
  const [today, setToday] = useState(listeningDayLabel);
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const update = () => setToday(listeningDayLabel());
    const timer = setTimeout(update, midnight.getTime() - now.getTime() + 50);
    document.addEventListener('visibilitychange', update);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', update); };
  }, [today]);
  useEffect(() => { if (me) ensureRecap('me', 'day'); }, [me, today, ensureRecap]);
  const r = me ? recapCache[`${me.id}:day`] : undefined;
  const peak = useMemo(() => {
    const h = new Array(24).fill(0) as number[];
    for (const at of feed?.todayPlays || []) h[new Date(at).getHours()]++;
    const max = Math.max(...h);
    return max > 0 ? h.indexOf(max) : null;
  }, [feed?.todayPlays]);
  const peakLabel = peak != null ? new Date(2000, 0, 1, peak).toLocaleTimeString(toLocale(language), { hour: '2-digit', minute: '2-digit', hour12: me?.timeFormat === '12' }) : null;
  const rep = feed?.onRepeat;
  const num = (n: number) => new Intl.NumberFormat(toLocale(language)).format(n);
  const foot = [peakLabel && t('home.dayPeak', { time: peakLabel }), rep && t('home.onRepeat', { title: rep.title, n: rep.plays })].filter(Boolean).join(' · ');
  // The day's songs by plays, one cover per album.
  const covers: { key: string; cover: string | null; albumId: string | null; title: string; artist: string }[] = [];
  for (const s of r?.topSongs || []) {
    const key = s.albumId || s.cover || s.title;
    if (!covers.some((c) => c.key === key)) covers.push({ key, cover: s.cover, albumId: s.albumId, title: s.title, artist: s.artist });
  }
  if (!showListeningDay(r, today)) return null;
  return (
    // The day over its covers, blurred (the first one), white text.
    <div className="tile day13 t-material58 material60dark material60blur artwork71" style={blurStyle(covers[0]?.cover, 300)}>
      <div className="hd10"><h2 style={{ margin: 0 }}>{t('home.daySoFar')}</h2></div>
      {/* The same three numbers as the recap's strip. */}
      <div className="st15">
        <div><b>{num(r?.minutes ?? 0)}</b><small>{t('recap.minutesL')}</small></div>
        <div><b>{num(r?.uniqueArtists ?? 0)}</b><small>{t('recap.artistsL')}</small></div>
        <div><b>{num(r?.trackCount ?? 0)}</b><small>{t('recap.tracksL')}</small></div>
      </div>
      {covers.length > 0 && (
        <div className="hrow dcv15">
          {covers.map((c) => (
            <button key={c.key} onClick={() => c.albumId && openAlbum(c.albumId)} style={{ cursor: c.albumId ? 'pointer' : 'default' }} title={`${c.title} — ${c.artist}`}>
              <CoverArt url={c.cover ?? undefined} fallbackLetter={c.artist[0] || '?'} className="cov" px={120} style={{ width: '100%', aspectRatio: '1' }} />
              <small>{c.title}</small>
            </button>
          ))}
        </div>
      )}
      {foot && <small className="muted" style={{ fontWeight: 700, display: 'block', marginTop: 10 }}>{foot}</small>}
    </div>
  );
}

function RateTile({ reviews = false, activity }: { reviews?: boolean; activity?: FeedResponse }) {
  const { t, myRatings, feed, openAlbum, spotifyCovers, showScreen } = useApp();
  const rated = useMemo(() => new Set(myRatings.map((r) => r.albumId)), [myRatings]);
  const unrated = useAlbums(((activity ?? feed)?.recentAlbumIds || []).filter((id) => !rated.has(id)).slice(0, 12));
  if (!unrated.length && !reviews) return null;
  return (
    // No card of its own: the covers under it are the cards.
    <div className="sec rt16">
      <div className="hd10"><h2 style={{ margin: 0 }}>{t(reviews ? 'home.toReview' : 'home.rateWhatPlayed')}</h2>
        {reviews && <QueueAction />}
        {reviews && <button className="find66" aria-label={t('discover.searchAria')} onClick={() => showScreen('discover')}><CompassSearchIcon /></button>}
      </div>
      {unrated.length ? (
        <CoverWall row loop items={unrated.map(({ id, album }) => ({ key: id, cover: spotifyCovers[album.id] || album.cover, title: album.title, artist: album.artist, artistId: album.artistId, onClick: () => openAlbum(album.id) }))} />
      ) : <p className="muted">{t('home.rateWhatPlayedEmpty')}</p>}
    </div>
  );
}

// ----- Trending in your circle (rev 10/11) -----

// A shelf of covers: rank on the cover, the friends' average under it.
function TrendingSection() {
  const { t, feed, openAlbum, spotifyCovers } = useApp();
  const list = feed?.trending || [];
  const loaded = useAlbums(list.map((x) => x.albumId));
  // The same album rated under its catalog id and its Spotify id shows once.
  const seen = new Set<string>();
  const known = loaded.filter(({ album }) => { const k = `${album.title}|${album.artist}`.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  if (!known.length) return null;
  return (
    <Shelf loop title={t('home.trendingTitle')}>
      {known.map(({ id, album }) => {
        const x = list.find((y) => y.albumId === id)!;
        return (
          <AlbumShelfCard key={id} cover={spotifyCovers[album.id] || album.cover} title={album.title} artist={album.artist} artistId={album.artistId} score={x.avg} onClick={() => openAlbum(album.id)} />
        );
      })}
    </Shelf>
  );
}

// Your rating streak: days in a row you rated something, and a nudge when
// today doesn't count yet.
// A small card: the flame, the count, the nudge, and the last seven days
// as piano keys (pressed = rated that day; today marked until it counts).
const PIANO_BLACK_KEYS = [1, 2, 4, 5, 6];
function StreakLine() {
  const { t, language, myRatings } = useApp();
  const { days, ratedToday, week } = useMemo(() => {
    const dates = myRatings.map((r) => r.createdAt);
    const tz = new Date().getTimezoneOffset();
    return { ...ratingStreak(dates, tz), week: recentRatingDays(dates, tz) };
  }, [myRatings]);
  const dayLetter = useMemo(() => {
    const f = new Intl.DateTimeFormat(toLocale(language), { weekday: 'narrow' });
    // 4 January 1970 was a Sunday.
    return (wd: number) => f.format(new Date(Date.UTC(1970, 0, 4 + wd, 12)));
  }, [language]);
  if (days < 1) return null;
  return (
    <div className={`stk20${ratedToday ? ' ok' : ''}`}>
      <span className="fl" aria-hidden="true"><i className="ic ic-flame" /></span>
      <span className="tx">
        <b>{t('streak.inRow', { n: days })}</b>
        <small>{ratedToday ? t('streak.today') : t('streak.keep')}</small>
      </span>
      <span className="wk pk22" aria-hidden="true">
        {week.map((d, i) => (
          <span key={i} className={`${d.rated ? 'on' : ''}${i === week.length - 1 ? ' td' : ''}`}><small>{dayLetter(d.weekday)}</small></span>
        ))}
        {PIANO_BLACK_KEYS.map((k) => <b key={k} style={{ left: `${(k / 7) * 100}%` }} />)}
      </span>
    </div>
  );
}

// December and January: the year in review, one tap from Home.
function YearCard() {
  const { t } = useApp();
  const year = yearRecapYear();
  const [before, after] = t('recap.yearTitle', { year }).split(String(year));
  return <a className="tile yr19 annual49tile" href={'/year-in-review?year=' + year}>
    <span className="k">{t('recap.yearKicker')}</span>
    <b>{before}{year}<span>{after}</span></b>
    <span className="annual49go" aria-hidden="true">→</span>
  </a>;
}

const HomeDiscovery = dynamic(() => import('./DiscoverScreen').then(m => m.HomeDiscovery));
const HomeStats = dynamic(() => import('./StatsScreen').then(m => m.StatsScreen));
const HOME_SECTIONS = [
  ['latest', 'home.latest'], ['stats', 'nav.stats'],
  ['concerts', 'concerts.title'], ['reviews', 'profile.tabReviews'],
] as const;
type HomeSection = typeof HOME_SECTIONS[number][0];

function QueueAction() {
  const { t } = useApp();
  const queue = useRateQueue();
  const [open, setOpen] = useState(false);
  return <>
    {!!queue.length && <button className="queue72" onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(true); }} aria-label={t('queue.cardTitle', { n: queue.length })}>
      {t('queue.start')} · {queue.length}
    </button>}
    {open && <RateQueueModal onClose={() => setOpen(false)} />}
  </>;
}

function HomeReviews() {
  const { t, feed } = useApp();
  const response = useCachedJson<{ reviews: Parameters<typeof ReviewCard>[0][] }>('/api/reviews/recent?from=0');
  // Use only reviews already visible in the viewer's feed. Public results are
  // a separate sample and cannot establish a friendship.
  const fallback = useCachedJson<FeedResponse>(feed ? null : '/api/feed?tz=' + new Date().getTimezoneOffset(), { sensitive: true });
  const activity = feed ?? fallback.data;
  const friends = activity?.events.filter(event => event.type === 'rating_review') ?? [];
  const shown = new Set(friends.map(event => event.user.id + '|' + event.albumId));
  const recent = response.data?.reviews ?? [];
  const reviews = recent.filter(review => !shown.has(review.user.id + '|' + review.albumId));
  useAlbums([...friends, ...reviews].map(review => review.albumId));
  return <div className="reviews66">
    <RateTile reviews activity={activity ?? undefined} />
    <section>
      <h2>{t('home.friendReviews')}</h2>
      {!activity && !fallback.failed ? <Loading shape="review" /> : friends.length ? <div className="home51reviews">{friends.map(event =>
        <ReviewCard key={event.user.id + '|' + event.albumId} user={event.user} createdAt={event.at}
          albumId={event.albumId} stars={event.stars} review={event.review}
          tags={recent.find(item => item.user.id === event.user.id && item.albumId === event.albumId)?.tags} />
      )}</div> : <p className="muted" role="status">{t(activity ? 'home.noFriendReviews' : fallback.failed ? 'generic.loadError' : 'app.loading')}
        {fallback.failed && <button className="btn" onClick={() => void fallback.reload()}>{t('crash.retry')}</button>}</p>}
    </section>
    {(reviews.length > 0 || !response.data?.reviews.length) && <section>
      <h2>{t('home.publicReviews')}</h2>
      {!response.data && !response.failed ? <Loading shape="review" /> : reviews.length ? <div className="home51reviews">{reviews.map(review => <ReviewCard key={review.user.id + '|' + review.albumId} {...review} />)}</div>
        : <div className="tile empty" role="status"><p>{t(response.failed ? 'generic.loadError' : response.data ? 'home.noPublicReviews' : 'app.loading')}</p>
          {response.failed && <button className="btn" onClick={() => void response.reload()}>{t('crash.retry')}</button>}</div>}
    </section>}
  </div>;
}

export function HomeScreen({ device }: { device: Device }) {
  const dayRow = useRef<HTMLDivElement>(null);
  const [dayReady, setDayReady] = useState(false);
  const [section, setSection] = useState<HomeSection>('latest');
  const { t, me, ensureRecap, recapCache, weekUnavailable, state } = useApp();
  const latestVisible = !!me && state.activeScreen === 'catalog' && section === 'latest';
  useEffect(() => {
    const row = dayRow.current;
    if (!row || dayReady || !latestVisible) return;
    if (typeof IntersectionObserver === 'undefined') {
      const timer = setTimeout(() => setDayReady(true), 0);
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setDayReady(true);
    }, { rootMargin: '480px' });
    observer.observe(row);
    return () => observer.disconnect();
  }, [latestVisible, dayReady]);
  const tabsRef = useTabRail<HTMLElement>(section, !!me && state.activeScreen === 'catalog');
  const sectionScroll = useRef(new Map<HomeSection, number>());
  const changingSection = useRef(false);
  const concertRequest = useContext(ConcertRequest);
  useLayoutEffect(() => {
    if (concertRequest && section !== 'concerts') {
      sectionScroll.current.set(section, window.scrollY);
      const frame = requestAnimationFrame(() => setSection('concerts'));
      return () => cancelAnimationFrame(frame);
    }
  }, [concertRequest, section]);
  useLayoutEffect(() => {
    if (!changingSection.current) return;
    changingSection.current = false;
    window.scrollTo({ top: sectionScroll.current.get(section) ?? 0, behavior: 'instant' });
  }, [section]);

  useEffect(() => { if (me) ensureRecap('me', 'week'); }, [me, ensureRecap]);
  const [seenWeek, setSeenWeek] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setSeenWeek(recapSeenWeek());
    read();
    window.addEventListener(RECAP_SEEN_EVENT, read);
    return () => window.removeEventListener(RECAP_SEEN_EVENT, read);
  }, []);

  if (!me) return null;
  const range = completedWeekRange(0, me.weekStart);
  const weekKey = range.start.toISOString().slice(0, 10);
  const week = isoWeekNumber(range.start);
  const r = recapCache[`${me.id}:week`];
  const seen = !!r && r.trackCount >= RECAP_MIN_TRACKS && seenWeek === weekKey;

  return (
    <>
      {/* the page heading for screen readers (the hot take, when there is one, has its own) */}
      <h1 className="sr">{t('nav.home')}</h1>
      <nav className="section51tabs home51tabs" ref={tabsRef} aria-label={t('nav.home')}>
        {HOME_SECTIONS.map(([key, label]) => <button key={key} aria-pressed={section === key} onClick={() => {
          if (section === key) return;
          tapFeedback();
          sectionScroll.current.set(section, window.scrollY);
          changingSection.current = true;
          setSection(key);
        }}>{t(label)}</button>)}
      </nav>
      {section !== 'latest' && <div key={section} className="home53panel">
        {section === 'stats' && <HomeStats device={device} />}
        {section === 'concerts' && <div className="concerts66"><ConcertsFeed showEmpty /><MyConcerts /></div>}
        {section === 'reviews' && <HomeReviews />}
      </div>}
      <div hidden={section !== 'latest'} className="home51latest home53panel">
      {section === 'latest' && <Ticker />}
      <div className="home48highlights">
      <div className="bento b3 home29bento">
        {!r && !weekUnavailable && <div className="tile recap25 weekWait13" aria-hidden="true">
          <span className="recap25head"><b>&nbsp;</b></span>
          <span className="recap25images"><span className="cov" /><span className="aav" /><span className="cov" /></span>
          <span className="recap33footer"><span className="recap25count">&nbsp;</span></span>
        </div>}
        {!seen && <RecapCard r={r} week={week} />}
      </div>
      {seen && r && <RecapCard r={r} week={week} />}
      {yearRecapOpen() && <YearCard />}
      </div>
      <RateQueueCard />
      <div className="home61flow">
        <FeedSection />
        <aside className="home61aside">
          <HeroTile />
          <StreakLine />
          <ImportNudge />
          <ActiveSwapCard />
        </aside>
      </div>
      <OnRepeatSection />

      <FriendsList />
      <ChristmasSection />

      <div ref={dayRow} className="sec two home29two">
        {dayReady && <DayTile />}
        <RateTile />
      </div>

      {dayReady && <FriendsPicksCard />}
      <OnRepeatSection friends />
      <TrendingSection />
      <DeferredSection screen="catalog">
        <Suspense fallback={<Loading shape="discover" />}>
          <HomeDiscovery />
        </Suspense>
      </DeferredSection>
      <HomeContinuation />
      </div>
    </>
  );
}
