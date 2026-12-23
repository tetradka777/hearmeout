'use client';
import { useScopedState } from '@/lib/useScopedState';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canAutoplayAudio, configureAmbientAudio, useAutoplay } from '@/lib/audioPreferences';
import { fetchTrackPreview } from '@/lib/deezer';
import { loadLanguage, toLocale, translate, type Language, type TranslationKey } from '@/lib/i18n';
import type { RecapData } from '@/lib/types';
import { parseYearDesign, yearPosterFilename, type YearDesign } from '@/lib/yearDesign';
import { ThermalScene } from './year18/ThermalScene';
import { RetroScene } from './year18/RetroScene';
import { drawYearPoster } from './year18/poster';
import type { YearChapter as Chapter, YearSound as Sound, YearSceneProps } from './year18/types';
import { yearRecapYear } from '@/lib/yearRecap';
import '@/styles/annual18-shell.css';
import '@/styles/annual18-thermal.css';
import '@/styles/annual18-retro.css';

type RequestState = { data: RecapData } | { error: number };
function trackKey(track: Sound) {
  return JSON.stringify([track.title, track.artist, track.albumId]);
}

export function YearReviewPage({ language: initialLanguage, year: requestedYear, user, chapter, design: requestedDesign }: {
  language: Language; year?: number; user?: string; chapter?: string; design?: YearDesign;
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
    fetch('/api/me', { signal: controller.signal }).then(async response => {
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

  if (result && 'data' in result) return <YearReview data={result.data} language={language} initialChapter={chapter} accountId={accountId} subject={user} initialDesign={requestedDesign} />;
  const state = !result ? 'loading' : result.error === 401 ? 'signin' : result.error === 403 ? 'private' : 'error';
  return <main className="rd annual49 annual18" data-design={parseYearDesign(requestedDesign)}>
    <div className="annual49message annual18-status" data-state={state}>
      <Link prefetch={false} href="/" className="annual49brand"><span className="logo"><i className="mk" />hearmeout</span></Link>
      <section className="annual18-status-window">
        <div className="annual18-status-cap" aria-hidden="true">hearmeout / year in review <span>●</span></div>
        <div className="annual18-status-glyph" aria-hidden="true"><i /><i /><i /><i /><i /><i /><b /></div>
        <h1>{t('recap.yearKicker')}</h1>
        {state === 'loading' ? <p role="status">{t('annual.loading')}</p> : state === 'signin'
          ? <><p>{t('annual.signInHint')}</p><Link prefetch={false} className="annual49button" href="/?auth=login">{t('pub.signIn')}</Link></>
          : state === 'private' ? <p role="status">{t('annual.private')}</p>
          : <><p role="status">{t('annual.unavailable')}</p><button className="annual49button" onClick={() => { setResult(null); setAttempt(n => n + 1); }}>{t('crash.retry')}</button></>}
      </section>
    </div>
  </main>;
}

export function YearReview({ data, language, initialChapter, accountId, subject, initialDesign }: {
  data: RecapData; language: Language; initialChapter?: string; accountId?: string; subject?: string; initialDesign?: YearDesign;
}) {
  const t = (key: TranslationKey, vars?: Record<string, string | number>) => translate(language, key, vars);
  const locale = toLocale(language);
  const [design, setDesign] = useState<YearDesign>(parseYearDesign(initialDesign));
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
      entries: a.decades.map(era => ({ title: String(era.decade) + 's', caption: t('annual.plays', { n: n.format(era.plays) }), track: era.track, weight: a.decades[0].plays > 0 ? 100 * era.plays / a.decades[0].plays : 0 })),
    }] : []),
    ...(data.topGenres.length ? [{ id: 'genres', label: t('recap.topGenres'), style: 'glow' as const,
      entries: data.topGenres.map(g => ({ title: g.genre, caption: g.pct + '%', track: a?.genreTracks[g.genre], weight: g.pct })),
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
      design, year, chapter: current.id, pill: 'hearmeout / ' + year, lead: current.label, emphasis: current.value ?? current.entries?.[0]?.title ?? '',
      caption: current.caption ?? '', tone: current.style,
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
    const file = new File([blob], yearPosterFilename(year, design, current.id), { type: 'image/png' });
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

  const Scene = design === 'retro' ? RetroScene : ThermalScene;
  const sceneProps: YearSceneProps = {
    data, chapter: current, chapters, year, index, hasViewed, language, peak, clipChoice,
    number: value => n.format(value), month, t, open,
    selectClip: i => { setUnavailable(false); setClipChoice(i); setMuted(false); setManualSound(true); },
  };
  return <main className="rd annual49 annual18" data-design={design} data-tone={current?.style ?? 'ink'}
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
      <nav className="annual18-designs" aria-label={t('annual.design')}>
        <button type="button" aria-pressed={design === 'thermal'} onClick={() => setDesign('thermal')}><i aria-hidden="true" />Thermal Scan</button>
        <button type="button" aria-pressed={design === 'retro'} onClick={() => setDesign('retro')}><i aria-hidden="true" />Retro OS</button>
      </nav>
      <Scene key={design} {...sceneProps} />
    </div> : <div className="annual49body">
      <div className="annual49progress" role="progressbar" aria-label={t('annual.chapters')} aria-valuemin={1} aria-valuemax={chapters.length} aria-valuenow={index + 1}>{chapters.map((c, i) => <i key={c.id} data-done={i <= index} />)}</div>
      <Scene key={design + current.id} {...sceneProps} />
      <footer className="annual49footer">
        <button className="annual49nav" onClick={() => step(-1)} aria-label={t('artist.back')}><i className="arr47" /></button>
        <button className="annual49button" onClick={() => void share()}>{t('recap.shareImage')}</button>
        <button className="annual49button" onClick={() => step(1)}>{t(index === chapters.length - 1 ? 'annual.finish' : 'onboarding.next')} <span aria-hidden="true">→</span></button>
        {shareError && <p role="status">{t('generic.loadError')}</p>}
      </footer>
    </div>}
  </main>;
}
