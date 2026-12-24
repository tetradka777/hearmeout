'use client';
import { useScopedState } from '@/lib/useScopedState';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canAutoplayAudio, configureAmbientAudio, useAutoplay } from '@/lib/audioPreferences';
import { fetchTrackPreview } from '@/lib/deezer';
import { loadLanguage, toLocale, translate, type Language, type TranslationKey } from '@/lib/i18n';
import type { RecapData, RecapTrackRef } from '@/lib/types';
import { yearRecapYear } from '@/lib/yearRecap';
import { CoverArt } from './ui/CoverArt';

type RequestState = { data: RecapData } | { error: number };
type Sound = Pick<RecapTrackRef, 'title' | 'artist' | 'albumId'>;
type Entry = { title: string; caption: string; cover?: string | null; track?: Sound | null };
type Chapter = {
  id: string; label: string; style: 'pulse' | 'ink' | 'glow';
  value?: string; caption?: string; track?: Sound | null; entries?: Entry[];
};

function trackKey(track: Sound) {
  return JSON.stringify([track.title, track.artist, track.albumId]);
}

export function YearReviewPage({ language: initialLanguage, year: requestedYear, user, chapter }: {
  language: Language; year?: number; user?: string; chapter?: string;
}) {
  const [accountId, setAccountId] = useState<string>();
  const [language, setLanguage] = useState(initialLanguage);
  const [result, setResult] = useState<RequestState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const t = (key: TranslationKey) => translate(language, key);
  useEffect(() => {
    const controller = new AbortController();
    const tz = new Date().getTimezoneOffset();
    const year = requestedYear ?? yearRecapYear();
    const offset = Math.min(0, year - new Date().getFullYear());
    const params = new URLSearchParams({ period: 'year', offset: String(offset), tz: String(tz) });
    if (user) params.set('userId', user);
    fetch('/api/recap?' + params, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) return { error: response.status };
      return { data: await response.json() as RecapData };
    }).then(value => {
      if (!controller.signal.aborted) setResult(value);
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ error: 503 });
    });
    fetch('/api/me?bootstrap=1', { signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const me = await response.json();
      if (typeof me.id === "string" && !controller.signal.aborted) setAccountId(me.id);
      const lang = me.language;
      if (lang === 'en' || lang === 'fr' || lang === 'es' || lang === 'de') {
        await loadLanguage(lang);
        if (!controller.signal.aborted) setLanguage(lang);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [requestedYear, user, attempt]);

  if (result && 'data' in result) return <YearReview data={result.data} language={language} initialChapter={chapter} accountId={accountId} subject={user} />;
  return <main className="rd annual49">
    <div className="annual49message">
      <Link prefetch={false} href="/" className="annual49brand"><span className="logo"><i className="mk" />hearmeout</span></Link>
      <h1>{t('recap.yearKicker')}</h1>
      {!result ? <p role="status">{t('annual.loading')}</p> : result.error === 401
        ? <Link prefetch={false} className="annual49button" href="/?auth=login">{t('pub.signIn')}</Link>
        : result.error === 403 ? <p role="status">{t('annual.private')}</p>
        : <><p role="status">{t('annual.unavailable')}</p><button className="annual49button" onClick={() => { setResult(null); setAttempt(n => n + 1); }}>{t('crash.retry')}</button></>}
    </div>
  </main>;
}

export function YearReview({ data, language, initialChapter, accountId, subject }: {
  data: RecapData; language: Language; initialChapter?: string; accountId?: string; subject?: string;
}) {
  const t = (key: TranslationKey, vars?: Record<string, string | number>) => translate(language, key, vars);
  const locale = toLocale(language);
  const n = new Intl.NumberFormat(locale);
  const month = (i: number, style: 'long' | 'short' = 'long') => new Date(Date.UTC(2020, i, 1)).toLocaleDateString(locale, { month: style, timeZone: 'UTC' });
  const a = data.annual;
  const year = a?.year ?? Number(data.range.start.slice(0, 4));
  const top = a?.topSongs.map(row => row.track) ?? data.topSongs;
  const topSongs = top.slice(0, 5);
  const first = a?.first;
  const peak = a?.months.indexOf(Math.max(...a.months)) ?? -1;
  const chapters: Chapter[] = [
    ...(first ? [{ id: 'first', label: t('annual.first'), style: 'pulse' as const, track: first.track,
      caption: new Date(first.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
      entries: [{ title: first.track.title, caption: first.track.artist, cover: first.track.cover }],
    }] : []),
    { id: 'minutes', label: t('annual.minutes'), style: 'ink', value: n.format(data.minutes),
      caption: a ? t('annual.days', { n: n.format(a.days) }) : undefined },
    ...(a && peak >= 0 && a.months[peak] > 0 ? [{ id: 'months', label: t('annual.months'), style: 'glow' as const,
      value: month(peak), caption: t('annual.minutesCount', { n: n.format(a.months[peak]) }), track: a.peakTrack,
    }] : []),
    ...(a?.decades.length ? [{ id: 'eras', label: t('annual.eras'), style: 'pulse' as const,
      value: String(a.decades[0].decade) + 's',
      entries: a.decades.map(era => ({ title: String(era.decade) + 's', caption: t('annual.plays', { n: n.format(era.plays) }), track: era.track })),
    }] : []),
    ...(data.topGenres.length ? [{ id: 'genres', label: t('recap.topGenres'), style: 'glow' as const,
      entries: data.topGenres.map(g => ({ title: g.genre, caption: g.pct + '%', track: a?.genreTracks[g.genre] })),
    }] : []),
    ...topSongs.slice(0, 3).map((song, i): Chapter => ({
      id: 'track-' + (i + 1), label: t('annual.trackRank', { n: i + 1 }), style: i === 1 ? 'ink' : 'pulse',
      track: song, caption: [t('annual.plays', { n: n.format(song.plays) }), a?.topSongs[i]?.firstAt && (t('annual.firstPlayed') + ' ' + new Date(a.topSongs[i].firstAt).toLocaleDateString(locale, { month: 'long', day: 'numeric' }))].filter(Boolean).join(' · '),
      entries: [{ title: song.title, caption: song.artist, cover: song.cover }],
    })),
    ...(topSongs.length ? [{ id: 'tracks', label: t('recap.topSongs'), style: 'ink' as const,
      caption: a ? t('annual.tracks', { n: n.format(a.uniqueSongs) }) : undefined,
      entries: topSongs.map(song => ({ title: song.title, caption: song.artist, cover: song.cover, track: song })),
    }] : []),
    ...(a?.topAlbums.length ? [{ id: 'albums', label: t('recap.topAlbumsL'), style: 'pulse' as const,
      caption: t('annual.albums', { n: n.format(a.albumCount) }),
      entries: a.topAlbums.map(album => ({ title: album.title, cover: album.cover,
        caption: album.artist + ' · ' + t('annual.minutesCount', { n: n.format(Math.round(album.ms / 60000)) }), track: album.track })),
    }] : []),
    ...(data.topArtists.length ? [{ id: 'artists', label: t('recap.topArtists'), style: 'glow' as const,
      caption: t('annual.artists', { n: n.format(data.uniqueArtists) }),
      entries: data.topArtists.map(artist => ({ title: artist.name, cover: artist.cover,
        caption: t('annual.plays', { n: n.format(artist.plays) }), track: a?.artistTracks[artist.id ?? artist.name] })),
    }] : []),
    { id: 'discoveries', label: t('recap.newArtists'), style: 'pulse', value: n.format(data.newArtists) },
    { id: 'summary', label: t('annual.summary'), style: 'ink' },
  ];

  // Reserve the tracks featured in dedicated chapters, then use an unused
  // representative or another recorded track for transitions.
  const reserved = new Set(chapters.flatMap(c => c.track ? [trackKey(c.track)] : []));
  const used = new Set<string>();
  const soundByChapter = new Map<string, Sound>();
  for (const c of chapters) {
    const options = [c.track, ...(c.entries ?? []).map(entry => entry.track), ...top.filter(track => !reserved.has(trackKey(track)))];
    const track = options.find((item): item is Sound => !!item && !used.has(trackKey(item)));
    if (track) { used.add(trackKey(track)); soundByChapter.set(c.id, track); }
  }

  const completionKey = accountId ? 'hmo:annual-complete:' + accountId + ':' + (subject ?? accountId) + ':' + year : null;
  const visited = useRef(new Set<string>());
  const completed = useMemo(() => {
    try { return !!completionKey && localStorage.getItem(completionKey) === '1'; }
    catch { return false; }
  }, [completionKey]);
  const [hasViewed, setHasViewed] = useScopedState(completionKey, completed);
  const resume = hasViewed && data.trackCount > 0 ? initialChapter ?? '' : '';
  const session = JSON.stringify([completionKey, initialChapter]);
  const [activeId, setActiveId] = useScopedState(session, resume);
  const [chapterDirection, setChapterDirection] = useState<'forward' | 'back'>('forward');
  const [entered, setEntered] = useScopedState(session, !!resume);
  const [clipChoice, setClipChoice] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [manualSound, setManualSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [shareError, setShareError] = useState(false);
  const autoplay = useAutoplay();
  const audio = useRef<HTMLAudioElement>(null);
  const surface = useRef<HTMLElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const current = entered ? chapters.find(c => c.id === activeId) : undefined;
  const index = chapters.findIndex(c => c.id === current?.id);
  const entry = current && clipChoice !== null ? current.entries?.[clipChoice] : undefined;
  const selected = entry?.track ?? (current ? soundByChapter.get(current.id) : undefined);
  const title = selected?.title, artist = selected?.artist, album = selected?.albumId;
  const enabled = !muted && (manualSound || autoplay);

  useEffect(() => {
    const element = audio.current;
    if (!element || !enabled || !title || !artist || (!manualSound && !canAutoplayAudio())) return;
    let cancelled = false;
    configureAmbientAudio();
    setUnavailable(false);
    const spotify = album && /^[a-z\d]{22}$/i.test(album) ? album : null;
    fetchTrackPreview(artist, title, spotify).then(clip => {
      if (cancelled) return;
      if (!clip?.preview) { setUnavailable(true); return; }
      element.src = clip.preview;
      if (!document.hidden) void element.play().catch(() => {});
    }).catch(() => { if (!cancelled) setUnavailable(true); });
    const pause = () => element.pause();
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener('pagehide', pause);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancelled = true;
      pause();
      element.removeAttribute('src');
      element.load();
      window.removeEventListener('pagehide', pause);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [enabled, title, artist, album, manualSound, current?.id]);

  function open(id: string) {
    setChapterDirection(chapters.findIndex(c => c.id === id) < index ? 'back' : 'forward');
    setActiveId(id);
    setEntered(true);
    visited.current.add(id);
    setUnavailable(false);
    setClipChoice(null);
    setManualSound(false);
    setShareError(false);
    requestAnimationFrame(() => { surface.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  }

  function step(delta: number) {
    const next = chapters[index + delta];
    if (next) open(next.id);
    else {
      if (delta > 0 && chapters.every(chapter => visited.current.has(chapter.id))) {
        setHasViewed(true);
        try { if (completionKey) localStorage.setItem(completionKey, '1'); } catch { /* storage disabled */ }
      }
      setEntered(false);
      setActiveId('');
      setManualSound(false);
    }
  }

  function toggleSound() {
    if (!enabled) { setMuted(false); setManualSound(true); return; }
    if (audio.current?.paused && audio.current.getAttribute('src')) {
      configureAmbientAudio();
      void audio.current.play().catch(() => {});
      return;
    }
    setMuted(true);
  }

  async function share() {
    if (!current) return;
    setShareError(false);
    const canvas = document.createElement('canvas');
    const summary = current.id === 'summary';
    drawYearPoster(canvas, {
      pill: 'hearmeout / ' + year, lead: current.label, emphasis: current.value ?? current.entries?.[0]?.title ?? '',
      caption: current.caption ?? '', chapter: current.id,
      months: current.id === 'months' ? a?.months.map((value, i) => ({label: month(i, 'short'), value})) : undefined,
      numbers: summary ? [
        { label: t('recap.minutesL'), value: n.format(data.minutes) },
        { label: t('recap.topArtists'), value: data.topArtists[0]?.name ?? '—' },
        { label: t('recap.topSongs'), value: top[0]?.title ?? '—' },
        { label: t('recap.topGenres'), value: data.topGenres[0]?.genre ?? '—' },
      ] : (current.entries?.slice(0, 5).map(row => ({ label: row.title, value: row.caption })) ?? []),
      ranking: summary ? [
        { label: t('recap.topArtists'), values: data.topArtists.map(row => row.name) },
        { label: t('recap.topSongs'), values: topSongs.map(row => row.title) },
      ] : [],
    });
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) { setShareError(true); return; }
    const file = new File([blob], 'hearmeout-' + year + '-' + current.id + '.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
  }

  const deck = current?.id === 'artists' || current?.id === 'albums';
  return <main className="rd annual49" data-chapter-direction={chapterDirection} data-tone={current?.style ?? 'ink'}
    ref={surface} tabIndex={-1} onKeyDown={event => {
      if (event.key === 'Escape') { setEntered(false); setClipChoice(null); return; }
      if (!current || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    }}
    onTouchStart={event => { pointer.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
    onTouchEnd={event => {
      if (!current || !pointer.current || (event.target as Element).closest('.annual49deck')) return;
      const dx = event.changedTouches[0].clientX - pointer.current.x;
      const dy = event.changedTouches[0].clientY - pointer.current.y;
      if (Math.abs(dx) > 65 && Math.abs(dx) > 1.4 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
      pointer.current = null;
    }}>
    <audio ref={audio} preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <header className="annual49bar">
      <Link prefetch={false} className="annual49nav" href="/" aria-label={t('nav.home')}><i className="arr47" /></Link>
      <span className="annual49now" title={title ? title + ' · ' + artist : undefined}>{title ? title + ' · ' + artist : 'hearmeout / ' + year}</span>
      {current ? <button className="annual49nav" disabled={!selected || unavailable} aria-label={playing ? t('player.pause') : t('player.play')} onClick={toggleSound}>
        <i className={playing ? 'ic ic-pause' : 'ic ic-play'} />
      </button> : <span aria-hidden="true" />}
    </header>
    {!current ? <div className="annual49landing">
      <div className="annual49hero">
        <p>{t('recap.yearKicker')}</p><h1>{t('recap.yearTitle', { year })}</h1>
        {data.trackCount > 0 ? <button className="annual49button" onClick={() => open(chapters[0].id)}>{t(hasViewed ? 'annual.replay' : 'annual.begin')} <span aria-hidden="true">→</span></button>
          : <p>{t('annual.empty')}</p>}
      </div>
      {hasViewed && data.trackCount > 0 && <section className="annual49chapters">
        <h2>{t('annual.chapters')}</h2>
        <div>{chapters.map(c => <button key={c.id} data-tone={c.style} onClick={() => open(c.id)}>
          <b>{c.label}</b><span aria-hidden="true">↗</span>
        </button>)}</div>
      </section>}
    </div> : <div className="annual49body">
      <div className="annual49progress" role="progressbar" aria-label={t('annual.chapters')} aria-valuemin={1} aria-valuemax={chapters.length} aria-valuenow={index + 1}>{chapters.map((c, i) => <i key={c.id} data-done={i <= index} />)}</div>
      <article key={current.id} className="annual49chapter" data-chapter={current.id} aria-label={current.label}>
        <h1>{current.label}</h1>
        {current.value && <strong className="annual49number">{current.value}</strong>}
        {current.caption && <p>{current.caption}</p>}
        {current.id === 'months' && a && <div className="annual49months" role="group" aria-label={t('annual.months')}>{a.months.map((minutes, i) => <div key={i} data-peak={i === peak} role="img" aria-label={month(i) + ': ' + t('annual.minutesCount', { n: n.format(minutes) })} title={month(i) + ': ' + n.format(minutes)}>
          <div style={{ height: Math.max(0, 100 * minutes / a.months[peak]) + '%' }} /><small aria-hidden="true">{month(i, 'short')}</small>
        </div>)}</div>}
        {current.entries && (current.entries.length === 1 && (current.id === 'first' || current.id.startsWith('track-')) ? <>
          <CoverArt className="annual49cover" url={current.entries[0].cover ?? undefined} fallbackLetter={current.entries[0].title[0]} px={512} />
          <h2>{current.entries[0].title}</h2><p>{current.entries[0].caption}</p>
        </> : <ol className={deck ? 'annual49deck' : 'annual49list'}>{current.entries.map((row, i) => <li key={i}>
          <button disabled={!row.track} aria-pressed={clipChoice === i} onClick={() => { setUnavailable(false); setClipChoice(i); setMuted(false); setManualSound(true); }}>
            <small>{String(i + 1).padStart(2, '0')}</small>
            {(deck || row.cover) && <CoverArt as="span" url={row.cover ?? undefined} fallbackLetter={row.title[0]} px={deck ? 320 : 72} className="annual49cover" />}
            <span><b>{row.title}</b><small>{row.caption}</small></span>
            {row.track && <i className="ic ic-play" aria-hidden="true" />}
          </button>
        </li>)}</ol>)}
        {current.id === 'summary' && <div className="annual49poster">
          <strong>{year}</strong>
          <div><h2>{t('recap.topArtists')}</h2><ol>{data.topArtists.map((row, i) => <li key={i}>{row.name}</li>)}</ol></div>
          <div><h2>{t('recap.topSongs')}</h2><ol>{topSongs.map((row, i) => <li key={i}>{row.title}</li>)}</ol></div>
          <div><h2>{t('recap.minutesL')}</h2><b>{n.format(data.minutes)}</b></div>
          <div><h2>{t('recap.topGenres')}</h2><b>{data.topGenres[0]?.genre ?? '—'}</b></div>
        </div>}
      </article>
      <footer className="annual49footer">
        <button className="annual49nav" onClick={() => step(-1)} aria-label={t('artist.back')}><i className="arr47" /></button>
        <button className="annual49button" onClick={() => void share()}>{t('recap.shareImage')}</button>
        <button className="annual49button" onClick={() => step(1)}>{t(index === chapters.length - 1 ? 'annual.finish' : 'onboarding.next')} <span aria-hidden="true">→</span></button>
        {shareError && <p role="status">{t('generic.loadError')}</p>}
      </footer>
    </div>}
  </main>;
}

function drawYearPoster(canvas: HTMLCanvasElement, { pill, lead, emphasis, caption, chapter, months, numbers, ranking }: {
  pill: string; lead: string; emphasis: string; caption: string; chapter: string;
  months?: { label: string; value: number }[];
  numbers: { label: string; value: string }[];
  ranking: { label: string; values: string[] }[];
}) {
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const background = ctx.createLinearGradient(0, 0, 1080, 1200);
  background.addColorStop(0, '#55308c');
  background.addColorStop(.7, '#211631');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = '#c4afff40';
  ctx.lineWidth = 5;
  for (let ring = 1; ring < 10; ring++) {
    ctx.beginPath();
    ctx.ellipse(1080, 80, ring * 51, ring * 23, -.45, 0, 2 * Math.PI);
    ctx.stroke();
  }
  // Wrap real long catalog names. Canvas maxWidth would distort the glyphs.
  function write(value: string, x: number, y: number, width: number, size: number, color: string, lines = 1) {
    if (!ctx) return;
    ctx.font = 'bold ' + size + 'px sans-serif';
    ctx.fillStyle = color;
    const words = value.trim().replace(/\s+/gu, ' ').split(' ');
    const rows: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) { rows.push(line); line = word; }
      else line = next;
    }
    if (line) rows.push(line);
    rows.slice(0, lines).forEach((row, i) => {
      const chars = Array.from(row);
      const truncated = i === lines - 1 && rows.length > lines;
      while (chars.length > 1 && ctx.measureText(chars.join('') + (truncated || chars.length < row.length ? '…' : '')).width > width) chars.pop();
      const cut = truncated || chars.length < Array.from(row).length;
      ctx.fillText(chars.join('') + (cut ? '…' : ''), x, y + i * (size + 8));
    });
  }
  write(pill.toUpperCase(), 66, 104, 948, 33, '#fac194');
  write(lead, 66, 230, 948, 68, '#fff3dd', 2);
  if (months?.length) {
    write(emphasis, 66, 390, 948, 90, '#c4afff');
    write(caption, 66, 468, 948, 39, '#fff3dd');
    const max = Math.max(1, ...months.map(m => m.value));
    const gap = 9, bar = (948 - gap * 11) / 12, base = 1080, height = 485;
    months.forEach((m, i) => {
      ctx.fillStyle = m.value === max ? '#fac194' : '#c4afff';
      const h = Math.max(0, m.value / max * height);
      if (h > 0) ctx.fillRect(66 + i * (bar + gap), base - h, bar, h);
      write(m.label, 66 + i * (bar + gap), 1128, bar, 24, '#fff3dd');
    });
  } else if (ranking.length) {
    ranking.forEach((column, i) => {
      const x = 66 + i * 480;
      write(column.label, x, 390, 435, 29, '#c4afff');
      column.values.slice(0, 5).forEach((value, rank) =>
        write((rank + 1) + '. ' + value, x, 450 + rank * 103, 435, 29, '#fff3dd', 3));
    });
    [numbers[0], numbers[3]].filter(Boolean).forEach(({ label, value }, i) => {
      const x = 66 + i * 480;
      write(label, x, 1026, 435, 30, '#c4afff');
      write(value, x, 1094, 435, 46, '#fff3dd', 2);
    });
  } else if (chapter === 'first' || chapter.startsWith('track-') || chapter === 'minutes' || chapter === 'discoveries') {
    write(emphasis, 66, 480, 948, 100, '#c4afff', 2);
    if (caption) write(caption, 66, 755, 948, 38, '#fff3dd', 2);
    if (numbers[0]?.value) write(numbers[0].value, 66, 906, 948, 45, '#fac194', 2);
  } else {
    if (emphasis) write(emphasis, 66, 390, 948, 68, '#c4afff');
    if (caption) write(caption, 66, 452, 948, 33, '#fff3dd');
    const start = emphasis || caption ? 540 : 390;
    numbers.slice(0, 5).forEach(({ label, value }, i) => {
      const y = start + i * 131;
      write((i + 1) + '. ' + label, 66, y, 948, 38, '#fff3dd');
      write(value, 103, y + 50, 900, 31, '#c4afff');
    });
  }
  write('hearmeoutt.art', 66, 1285, 948, 30, '#fac194');
}
