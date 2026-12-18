'use client';

import { useEffect, useMemo, useState } from 'react';
import { recapToneStyle } from '@/lib/recapTone';
import { ArtistAvatar, ArtistName, useOpenArtist } from '../ui/ArtistName';
import { fmt1, fmtHours } from '@/lib/numberFormat';
import { useApp } from '@/lib/AppContext';
import type { Device, StatsCalendarDay, StatsData, StatsPeriodType, StatsSeasonKey } from '@/lib/types';
import { PreviewButton } from '../redesign/PreviewButton';
import { CoverArt } from '../ui/CoverArt';
import { BookmarkIcon, HeartIcon } from '../ui/Icons';
import type { AlbumDetail } from '@/lib/spotifyCatalog';
import { toLocale, quoted, type Language } from '@/lib/i18n';
import type { WeekStart } from '@/lib/palettes';
import { formatHour, formatRelative } from '@/lib/format';
import { recapLine } from '@/lib/recapLine';
import { completedWeekRange, isoWeekNumber } from '@/lib/weeks';
import { calendarMonths } from '@/lib/calendarLayout';
import { cachedJson } from '@/lib/cachedJson';
import { cachedStats, storeStats } from '@/lib/statsClientCache';

type T = ReturnType<typeof useApp>['t'];

// Day / month names and durations in the interface language (the API's own
// labels are English placeholders).
const wdShort = (d: Date, lang: Language) => d.toLocaleDateString(toLocale(lang), { weekday: 'short', timeZone: 'UTC' });
const dayLabelOf = (d: Date, lang: Language) => d.toLocaleDateString(toLocale(lang), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
function durLong(min: number, t: T): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} ${t('unit.h')}${m ? ` ${m} ${t('unit.m')}` : ''}` : `${m} ${t('unit.m')}`;
}
function durShort(min: number, t: T): string {
  if (!min) return '–';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}${t('unit.h')}${String(m).padStart(2, '0')}` : `${m}${t('unit.m')}`;
}
function level(minutes: number): number {
  if (minutes === 0) return 0;
  if (minutes < 60) return 1;
  if (minutes < 120) return 2;
  if (minutes < 240) return 3;
  return 4;
}
function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function ListeningCalendar({ data, periodLabel, t, language, weekStart }: { data: StatsData; periodLabel: string; t: T; language: Language; weekStart: WeekStart }) {
  const { periodType, calendar } = data;
  const [selected, setSelected] = useState<string | null>(null);

  // Local calendar date, not UTC (redesign fix, item 22) — toISOString()
  // shifts to UTC first, so anyone west of Greenwich in the evening, or
  // east of it past midnight UTC, got "today" highlighted a day off.
  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);
  const inPeriodToday = calendar.days.some((d) => d.date === todayKey && !d.future);
  const fallbackReadout = inPeriodToday
    ? calendar.days.find(d => d.date === todayKey)
    : calendar.days.find(d => !d.future && d.date === calendar.bestDay?.date) ?? calendar.days.find(d => !d.future);
  const readoutDay: StatsCalendarDay | { date: string; minutes: number; tracks: number; topArtist: string | null } | null =
    (selected && calendar.days.find((d) => d.date === selected)) || fallbackReadout || null;

  const dayLabel = (d: Date) => dayLabelOf(d, language);
  const dayBtn = (d: StatsCalendarDay, cls: string, inner: React.ReactNode) => (
    <button
      key={d.date}
      className={`cd ${cls} l${level(d.minutes)}${d.date === todayKey ? ' today' : ''}${readoutDay?.date === d.date ? ' chosen42' : ''}`}
      onClick={() => setSelected(d.date)}
      aria-pressed={readoutDay?.date === d.date}
      aria-label={`${dayLabel(parseDay(d.date))}: ${d.minutes ? durLong(d.minutes, t) : t('stats.calNoListening')}`}
    >
      {inner}
    </button>
  );

  let gridEl: React.ReactNode;

  if (periodType === 'week') {
    gridEl = (
      <div className="calweek">
        {calendar.days.map((d) => {
          const date = parseDay(d.date);
          const wd = <><span className="wd">{wdShort(date, language)}</span><span className="dn">{date.getUTCDate()}</span></>;
          if (d.future) return <div key={d.date} className="cd cw fut">{wd}<span className="hm">–</span></div>;
          return dayBtn(d, 'cw', <>{wd}<span className="hm">{durShort(d.minutes, t)}</span></>);
        })}
      </div>
    );
  } else {
    const weekdays = Array.from({ length: 7 }, (_, i) => wdShort(new Date(Date.UTC(2026, 10, (weekStart === 'mon' ? 2 : 1) + i)), language));
    gridEl = <div className={'calendar41months ' + (periodType === 'season' ? 'season' : '')}>
      {calendarMonths(calendar.days, weekStart).map(month => <section className="calendar41month" key={month.key} aria-label={month.date.toLocaleDateString(toLocale(language), { month: 'long', year: 'numeric', timeZone: 'UTC' })}>
        {periodType === 'season' && <h3>{month.date.toLocaleDateString(toLocale(language), { month: 'long', timeZone: 'UTC' })}</h3>}
        <div className="calendar41weekdays" aria-hidden="true">{weekdays.map((day, i) => <span key={i}>{day}</span>)}</div>
        <div className="calendar41grid">{month.cells.map((d, i) => !d ? <span key={i} className="calendar41blank" /> : d.future ? <span key={d.date} className="cd fut"><span className="n">{parseDay(d.date).getUTCDate()}</span></span> : dayBtn(d, '', <span className="n">{parseDay(d.date).getUTCDate()}</span>))}</div>
      </section>)}
    </div>;
  }

  return (
    <div className="tile t-ink s3 cal11 calendar25 calendar41 calendar42">
      <h2>{t('stats.calendarTitle')}</h2>
      <span className="calendar25period">{periodLabel}</span>
      <div className="cal">
        <div className="calendar42summary"><span>{t('stats.activeDaysCompact', { n: calendar.activeDays })}</span><span>{t('stats.streakCompact', { n: calendar.longestStreak })}</span></div>
        <div className="calscroll">{gridEl}</div>
        <div className="calread" aria-live="polite">
          <span className="d">{readoutDay ? dayLabel(parseDay(readoutDay.date)) : periodLabel}</span>
          <span className="big">{readoutDay ? durLong(readoutDay.minutes, t) : '—'}</span>
          <span className="muted">{readoutDay?.minutes ? t('stats.calTracksMostPlayed', { tracks: readoutDay.tracks, artist: readoutDay.topArtist || '—' }) : t('stats.calNoListening')}</span>
        </div>
        <div className="callegend">
          <span>{t('stats.calLegendLabel')}</span>
          {[['0', 0], [`<1${t('unit.h')}`, 1], [`1–2${t('unit.h')}`, 2], [`2–4${t('unit.h')}`, 3], [`4${t('unit.h')}+`, 4]].map(([label, l]) => (
            <div key={l}><i className={`cd l${l}`} />{label}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StatsScreen(_props: { device: Device }) {
  const { t, language, me, lovedItems, toggleLoved, openRecap, ensureRecap, recapCache, laterItems, toggleLaterTrack, showToast, myRatings, openAlbum } = useApp();
  const openArtist = useOpenArtist();
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [savingRow, setSavingRow] = useState<number | null>(null);

  // Listen later from Recently played (spec 13.20): a track bookmark needs
  // its album and its position in that album. Synced plays carry the
  // Spotify album id; imported history may only have the album title, which
  // is resolved to an id first. The position comes from the album's
  // tracklist (matched by track id, else title).
  const toggleRecentLater = async (p: StatsData['recentPlays'][number], row: number) => {
    const saved = laterItems.find((li) => li.type === 'track' && li.title === p.title && li.artist === p.artist);
    if (saved) { await toggleLaterTrack(saved.albumId, saved.trackIndex ?? 0, p.title, p.artist, p.cover); return; }
    setSavingRow(row);
    try {
      let albumId = p.albumId;
      if (!albumId && p.album) {
        const r = await fetch(`/api/spotify/resolve-album?title=${encodeURIComponent(p.album)}&artist=${encodeURIComponent(p.artist)}`);
        albumId = r.ok ? (await r.json()).id : null;
      }
      const detail: AlbumDetail | null = albumId ? await fetch(`/api/spotify/album/${albumId}`).then((r) => (r.ok ? r.json() : null)) : null;
      const index = detail ? detail.tracklist.findIndex((tr) => (p.trackId && tr.id === p.trackId) || tr.title.toLowerCase() === p.title.toLowerCase()) : -1;
      if (!albumId || index < 0) { showToast(t('stats.laterNoAlbum')); return; }
      await toggleLaterTrack(albumId, index, p.title, p.artist, p.cover);
    } finally {
      setSavingRow(null);
    }
  };
  const [periodType, setPeriodType] = useState<StatsPeriodType>('week');
  const [offset, setOffset] = useState(0);
  const [seasonKey, setSeasonKey] = useState<StatsSeasonKey | null>(null);
  const [data, setData] = useState<StatsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  function changePeriod(next: StatsPeriodType) {
    if (next === periodType) return;
    setOffset(0);
    setSeasonKey(null);
    setData(null);
    setPeriodType(next);
  }

  // Recap tile (spec 6.5): "Your week N recap is ready", the week's real
  // generated line (lib/recapLine.ts), and it opens the weekly recap.
  useEffect(() => { if (me) ensureRecap('me', 'week'); }, [me, ensureRecap]);
  const weekRecap = me ? recapCache[`${me.id}:week`] : undefined;
  const weekRecapLine = weekRecap ? recapLine(weekRecap, language, t) : null;

  // A period seen before shows at once from the session cache and refreshes
  // in the background; the load restarts only when the period (or the week
  // start setting) changes, not on every refresh of `me`.
  const weekStartPref = me?.weekStart;
  useEffect(() => {
    if (!me || !weekStartPref) return;
    let cancelled = false;
    const paramsFor = (season: StatsSeasonKey | null) => {
      const p = new URLSearchParams({ period: periodType, weekStart: weekStartPref });
      if (periodType === 'season') { if (season) p.set('season', season); }
      else p.set('offset', String(offset));
      return p.toString();
    };
    // With no season chosen yet the server answers for the current season:
    // keep that answer under the season's own key too, and select it.
    const pickSeason = (d: StatsData) => {
      if (periodType !== 'season' || seasonKey) return;
      const cur = d.seasonChips.find((c) => c.current) || d.seasonChips[d.seasonChips.length - 1];
      if (cur) { storeStats(paramsFor(cur.key), d); setSeasonKey(cur.key); }
    };
    const key = paramsFor(seasonKey);
    const hit = cachedStats(key);
    setData(hit ? hit.data : null);
    setFailed(false);
    if (hit) pickSeason(hit.data);
    if (hit?.fresh) return;
    cachedJson<StatsData>(`/api/stats?${key}`, { maxAgeMs: 60000 }).then((d) => {
      if (!d) { if (!cancelled) setFailed(true); return; }
      // Kept even if you've already switched away, so coming back is instant.
      storeStats(key, d);
      if (cancelled) return;
      setData(d);
      pickSeason(d);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodType, offset, seasonKey, me?.id, weekStartPref, retry]);

  if (!me) return null;

  const maxHeat = Math.max(1, ...(data?.heatmap ?? [1]));
  const maxBar = Math.max(0, ...(data?.bars.filter(b => !b.future).map(b => b.hours) ?? []));

  const PERIOD_TYPES: { key: StatsPeriodType; label: string }[] = [
    { key: 'week', label: t('stats.periodWeek') },
    { key: 'month', label: t('stats.periodMonth') },
    { key: 'season', label: t('stats.periodSeason') },
  ];

  const periodText = (() => {
    if (!data || !data.calendar.days.length) return null;
    const loc = toLocale(language);
    const days = data.calendar.days;
    const first = parseDay(days[0].date), last = parseDay(days[days.length - 1].date);
    if (periodType === 'week') {
      const fmt = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' });
      return { label: fmt.formatRange(first, last), sub: offset === 0 ? t('stats.thisWeek').toLowerCase() : offset === -1 ? t('stats.lastWeek').toLowerCase() : '' };
    }
    if (periodType === 'month') {
      const label = first.toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' });
      return { label: label.charAt(0).toUpperCase() + label.slice(1), sub: offset === 0 ? t('stats.thisMonth').toLowerCase() : offset === -1 ? t('stats.lastMonth').toLowerCase() : '' };
    }
    const chip = data.seasonChips.find((c) => c.key === seasonKey);
    const name = t(`season.${seasonKey === 'winterd' ? 'winter' : seasonKey}` as never);
    return { label: `${name} ${chip?.year ?? first.getUTCFullYear()}`, sub: chip?.current ? t('stats.seasonInProgress') : t('stats.seasonComplete') };
  })();
  const tf = me.timeFormat ?? '24';
  const peak = data?.peakHour != null ? formatHour(data.peakHour, tf) : '–';
  const busiestBar = data?.bars.findIndex(bar => !bar.future && bar.hours > 0 && bar.hours === maxBar) ?? -1;
  const barsLabel = t(periodType === 'season' ? 'stats.hoursPerWeek' : 'stats.hoursPerDay');
  const barLabel = (index: number, fallback: string) => {
    const date = data?.calendar.days[index * (periodType === 'season' ? 7 : 1)]?.date;
    return date ? dayLabelOf(new Date(`${date}T12:00:00Z`), language) : fallback;
  };
  const barsAxis = (() => {
    if (!data || !data.bars.length || !data.calendar.days.length) return null;
    const loc = toLocale(language);
    const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
    const days = data.calendar.days;
    if (periodType === 'week') {
      return <div className="axis wk" aria-hidden="true">{days.map((d) => <span key={d.date}>{day(d.date).toLocaleDateString(loc, { weekday: 'short', timeZone: 'UTC' })}</span>)}</div>;
    }
    const fmt: Intl.DateTimeFormatOptions = periodType === 'month' ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' };
    return <div className="axis" aria-hidden="true"><span>{day(days[0].date).toLocaleDateString(loc, fmt)}</span><span>{day(days[days.length - 1].date).toLocaleDateString(loc, fmt)}</span></div>;
  })();
  const artistLeader = data?.topArtists[0];
  const albumLeader = data?.topAlbums?.[0];
  const leaderRating = albumLeader && myRatings.find(r => r.albumId === albumLeader.albumId)?.stars;
  const deltaTxt = !data ? '' : data.comparisonNote === 'first_season' ? t('stats.firstSeason')
    : data.comparisonPct != null ? `${data.comparisonPct >= 0 ? '+' : '−'}${Math.abs(data.comparisonPct)}% ${t(periodType === 'season' ? 'stats.vsPreviousSeason' : periodType === 'month' ? (offset === 0 ? 'stats.vsLastMonth' : 'stats.vsMonthBefore') : (offset === 0 ? 'stats.vsLastWeek' : 'stats.vsWeekBefore'))}` : '';

  return (
    <section className="stats52 stats61" aria-label={t('stats.title')}>
      <h1>{t('stats.title')}</h1>
      <div className="stats52controls">
        <div className="chips" role="group" aria-label={t('recap.periodLabel')}>
          {PERIOD_TYPES.map((p) => (
            <button key={p.key} className={`chip${periodType === p.key ? ' on' : ''}`} aria-pressed={periodType === p.key} onClick={() => changePeriod(p.key)}>{p.label}</button>
          ))}
        </div>
      </div>

      {!data ? (
        failed ? <div className="tile t-paper" role="status"><p>{t('generic.loadError')}</p><button className="btn" data-action61="primary" onClick={() => setRetry(n => n + 1)}>{t('crash.retry')}</button></div> : <p className="muted" style={{ fontWeight: 600 }}>{t('stats.loading')}</p>
      ) : (
        <>
          <div className="stats52grid">
            <section className="stats52card stats52hero">
              <div>
                <div className="period66">
                  <h2>{t('annual.minutes')}</h2>
                  <label>
                    {periodText?.label ?? data.periodLabel}
                    <i className="ic ic-chev" aria-hidden="true" />
                    {periodType === 'season' ?
                      <select aria-label={t('stats.periodSeason')} value={seasonKey ?? ''} onChange={e => { setData(null); setSeasonKey(e.target.value as StatsSeasonKey); }}>
                        {data.seasonChips.map(c => <option key={c.key} value={c.key}>
                          {t(`season.${c.key === 'winterd' ? 'winter' : c.key}` as never)} {c.year}{c.current ? ' · ' + t('stats.seasonNow') : ''}
                        </option>)}
                      </select> :
                      <select aria-label={t('recap.periodLabel')} value={offset} onChange={e => { setData(null); setOffset(Number(e.target.value)); }}>
                        <option value="0">{t(periodType === 'week' ? 'stats.thisWeek' : 'stats.thisMonth')}</option>
                        <option value="-1">{t(periodType === 'week' ? 'stats.lastWeek' : 'stats.lastMonth')}</option>
                      </select>}
                  </label>
                </div>
                <strong className="stats52total">{(data.minutes ?? data.calendar.days.reduce((total, day) => total + day.minutes, 0)).toLocaleString(toLocale(language))}</strong>
                {deltaTxt && <p className="stats52delta">{deltaTxt}</p>}
              </div>
              {busiestBar >= 0 && <div>
                <div className="stats52bars" aria-hidden="true">
                  {data.bars.map((bar, i) => <i key={i} className={i === busiestBar ? 'peak' : undefined} style={{ height: !bar.future && bar.hours ? Math.max(4, bar.hours / maxBar * 100) + '%' : 0 }} title={bar.label + ': ' + bar.hours + t('unit.h')} />)}
                </div>
                {barsAxis}
                <ul className="sr" aria-label={barsLabel}>
                  {data.bars.map((bar, i) => !bar.future && <li key={i}>{barLabel(i, bar.label)}: {bar.hours.toLocaleString(toLocale(language))} {t('unit.h')}</li>)}
                </ul>
              </div>}
            </section>
            {data.trackCount > 0 && <div className="story66">
              {artistLeader && <button className="leader66" onClick={() => openArtist(artistLeader.name, artistLeader.id)}>
                <span>{t('stats.topArtistNo1')}</span>
                <ArtistAvatar name={artistLeader.name} id={artistLeader.id} size={80} />
                <b>{artistLeader.name}</b>
                <small>{fmtHours(artistLeader.hours)}{t('unit.h')} · {t('stats.playsN', { n: artistLeader.plays })}</small>
              </button>}
              {albumLeader && <button className="leader66" onClick={() => openAlbum(albumLeader.albumId)}>
                <span>{t('stats.topAlbumNo1')}</span>
                <span><CoverArt url={albumLeader.cover ?? undefined} fallbackLetter={albumLeader.title[0] || '?'} className="cov" px={120} style={{ width: 80, height: 80 }} /></span>
                <b>{albumLeader.title}</b>
                <small>{albumLeader.artist} · {fmtHours(albumLeader.hours)}{t('unit.h')}</small>
                {leaderRating != null && <small className="stats61rankScore"><i className="ic ic-star" aria-hidden="true" /><span className="sr">{t('album.ratingOne')}: </span>{fmt1(leaderRating)}</small>}
              </button>}
              <dl className="numbers66">
                <div><dt>{t('stats.tracks')}</dt><dd>{data.trackCount.toLocaleString(toLocale(language))}</dd></div>
                <div><dt>{t('home.cornerArtists')}</dt><dd>{data.artistCount.toLocaleString(toLocale(language))}</dd></div>
                <div><dt>{t('profile.avgScoreL')}</dt><dd>{data.avgRating > 0 ? fmt1(data.avgRating) : '–'}</dd></div>
                <div><dt>{t('recap.newArtists')}</dt><dd>{data.newArtistCount.toLocaleString(toLocale(language))}</dd></div>
              </dl>
            </div>}
            {data.trackCount > 0 && (data.topArtists.length > 1 || (data.topAlbums?.length ?? 0) > 1) && <div className="stats52rankings">
                <p className="basis66">{t('stats.byTime')}</p>
                {data.topArtists.length > 1 && <section className="stats52card">
                  <h2>{t('stats.topArtists')}</h2>
                  <ol start={2}>{data.topArtists.slice(1).map((artist, i) => <li key={artist.id || artist.name}>
                    <button className="stats52rank" onClick={() => openArtist(artist.name, artist.id)}>
                      <span className="stats52rankNo">{i + 2}</span>
                      <ArtistAvatar name={artist.name} id={artist.id} size={42} />
                      <span className="stats52name"><b>{artist.name}</b></span>
                      <small className="stats61rankValue"><span>{fmtHours(artist.hours)}{t('unit.h')}</span><span>{t('stats.playsN', { n: artist.plays })}</span></small>
                    </button>
                  </li>)}</ol>
                </section>}
                {data.topAlbums && data.topAlbums.length > 1 && <section className="stats52card">
                  <h2>{t('stats.topAlbums')}</h2>
                  <ol start={2}>{data.topAlbums.slice(1).map((album, i) => {
                    const rating = myRatings.find(r => r.albumId === album.albumId)?.stars;
                    return <li key={album.albumId}>
                      <button className="stats52rank" onClick={() => openAlbum(album.albumId)}>
                        <span className="stats52rankNo">{i + 2}</span>
                        <CoverArt url={album.cover ?? undefined} fallbackLetter={album.title[0] || '?'} className="cov" px={48} style={{ width: 42, height: 42 }} />
                        <span className="stats52name"><b>{album.title}</b><small>{album.artist}</small></span>
                        <small className="stats61rankValue">
                          <span>{fmtHours(album.hours)}{t('unit.h')}</span>
                          {rating != null && <span className="stats61rankScore"><i className="ic ic-star" aria-hidden="true" /><span className="sr">{t('album.ratingOne')}: </span>{fmt1(rating)}</span>}
                        </small>
                      </button>
                    </li>;
                  })}</ol>
                </section>}
              </div>}

            {/* Time of day and genres in one tile. */}
            {data.trackCount > 0 && <div className="stats52card listening25">
              <div className="listening25head"><h2>{t('stats.whenYouListen')}</h2>{data.peakHour != null && <span className="pill">{t('stats.peakHour')} · {peak}</span>}</div>
              <div className="tod" aria-hidden="true">
                {data.heatmap.map((n, h) => <i key={h} className={h === data.peakHour ? 'pk' : ''} style={{ height: `${n ? Math.max(4, Math.round((n / maxHeat) * 100)) : 0}%` }} title={formatHour(h, tf)} />)}
              </div>
              <div className="todax" aria-hidden="true">{[0, 6, 12, 18, 23].map((h) => <span key={h}>{formatHour(h, tf)}</span>)}</div>
              <ul className="sr" aria-label={t('stats.whenYouListen')}>
                {data.heatmap.map((plays, hour) => <li key={hour}>{formatHour(hour, tf)}: {t('stats.playsN', { n: plays })}</li>)}
              </ul>
              {data.genreSplit.length > 0 && (
                <>
                  <h2 style={{ marginTop: 22 }}>{t('stats.genreSplit')}</h2>
                  <div className="glegend">
                    {data.genreSplit.map((g) => (
                      <span key={g.genre}>{g.genre === 'other' ? t('stats.genreOther') : g.genre} <b>{g.pct}%</b></span>
                    ))}
                  </div>
                </>
              )}
            </div>}

            {data.recentPlays.length > 0 && <div className="stats52card recent25 recent53">
              <div className="recent25head"><h2>{t('stats.recentPlays')}</h2>{data.recentPlays.length > 3 && <button className="btn ghost" data-action61="quiet" aria-expanded={showAllRecent} onClick={() => setShowAllRecent((v) => !v)}>{t(showAllRecent ? 'stats.recentShowLess' : 'stats.recentViewAll')}</button>}</div>
                <div className="recent25list">
                  {data.recentPlays.slice(0, showAllRecent ? 8 : 3).map((p, i) => {
                    const loved = lovedItems.some((li) => li.type === 'track' && li.title === p.title && li.artist === p.artist);
                    const later = laterItems.some((li) => li.type === 'track' && li.title === p.title && li.artist === p.artist);
                    return (
                      <div className="recent25row" key={i}>
                        <CoverArt url={p.cover ?? undefined} fallbackLetter={p.artist[0] || '?'} className="cov" px={56} style={{ width: 42, height: 42 }} />
                        <span className="recent25info">
                        <b>{p.title}</b>
                        <small className="muted" style={{ fontWeight: 600 }}><ArtistName name={p.artist} albumId={p.albumId} size={16} /></small>
                          <time dateTime={p.playedAt}>{formatRelative(p.playedAt, language)}</time>
                        </span>
                        <span className="acts13">
                          <PreviewButton tracks={[{ title: p.title, artist: p.artist, cover: p.cover, albumId: p.albumId }]} size={44} />
                          <button className={`ib love${loved ? ' on' : ''}`} aria-pressed={loved} onClick={() => toggleLoved('track', p.title, p.artist, p.trackId, p.cover)} aria-label={loved ? t('album.removeFromLoved') : t('album.addToLoved')}>
                            <HeartIcon />
                          </button>
                          <button className={`ib love later${later ? ' on' : ''}`} aria-pressed={later} disabled={savingRow === i} onClick={() => toggleRecentLater(p, i)} aria-label={later ? t('track.removeLater') : t('track.saveLater')}>
                            <BookmarkIcon />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>
            </div>}

            {data.trackCount === 0 && <div className="tile empty stats52empty" role="status"><p>{t('stats.notEnough')}</p></div>}
            <ListeningCalendar key={periodType + data.periodLabel} periodLabel={periodText?.label ?? data.periodLabel} data={data} t={t} language={language} weekStart={me.weekStart ?? 'mon'} />
          </div>

          {weekRecap && weekRecap.trackCount > 0 && <div className="sec">
            <button className="tile t-rc" style={{ ...recapToneStyle({ topGenres: data.genreSplit, topArtists: data.topArtists }), textAlign: 'left', width: '100%', display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }} onClick={() => openRecap('me', 'week')}>
              <div>
                <span className="pill">{t('stats.recapLinkEyebrow')}</span>
                <h2 style={{ margin: '14px 0 4px' }}>{t('stats.recapWeekTitle', { n: isoWeekNumber(completedWeekRange(0, me.weekStart).start) })}</h2>
                {weekRecapLine && <p style={{ fontWeight: 700 }}>{quoted(language, `${weekRecapLine.lead}${weekRecapLine.em ? ` ${weekRecapLine.em}` : ''}`)}</p>}
              </div>
              <span style={{ fontWeight: 800 }}>{t('stats.recapLinkCta')} →</span>
            </button>
          </div>}
        </>
      )}
    </section>
  );
}
