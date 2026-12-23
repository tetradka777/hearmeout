'use client';

import type { CSSProperties } from 'react';
import { CoverArt } from '../ui/CoverArt';
import type { YearSceneProps } from './types';

// False colour is applied to a dedicated presentation copy of real artwork,
// never the source, the readable original thumbnail or the protected vinyl.
const colors = ['#070b2a', '#172987', '#2250cc', '#00aacc', '#4cc56b', '#e7dc4c', '#f59334', '#e44425', '#b91d36'];
const channel = (offset: number) => colors.map(color => (parseInt(color.slice(offset, offset + 2), 16) / 255).toFixed(4)).join(' ');
const point = (radius: number, angle: number) => [150 + radius * Math.cos(angle), 150 + radius * Math.sin(angle)];
function contour(radii: number[]) {
  const points = radii.map((radius, i) => point(radius, i * Math.PI * 2 / radii.length - Math.PI / 2));
  const midpoint = (a: number[], b: number[]) => `${((a[0] + b[0]) / 2).toFixed(2)},${((a[1] + b[1]) / 2).toFixed(2)}`;
  return `M${midpoint(points[points.length - 1], points[0])} ${points.map((p, i) => `Q${p[0].toFixed(2)},${p[1].toFixed(2)} ${midpoint(p, points[(i + 1) % points.length])}`).join(' ')} Z`;
}
function Palette() {
  return <svg className="thermal18-palette" width="0" height="0" aria-hidden="true"><defs>
    <filter id="hmo18-thermal-palette" colorInterpolationFilters="sRGB">
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer><feFuncR type="discrete" tableValues={channel(1)} /><feFuncG type="discrete" tableValues={channel(3)} /><feFuncB type="discrete" tableValues={channel(5)} /></feComponentTransfer>
    </filter>
  </defs></svg>;
}

// A stylised thermal contour. Real month intensities shape the outline when
// available; the discovery scene instead uses a non-data lens motif. Its
// numerical value is displayed independently, never inferred from colour.
function HeatRecord({ values, variant = 'minute' }: { values?: number[]; variant?: 'minute' | 'discovery' | 'landing' }) {
  const real = values?.length === 12 ? values : undefined;
  const max = real ? Math.max(...real, 1) : 1;
  const intensity = Array.from({ length: 12 }, (_, slot) => real ? real[slot] / max : variant === 'discovery' ? .48 + .28 * Math.cos(slot * Math.PI / 6) : .6);
  const rings = colors.map((color, band) => {
    const scale = 1 - band * .095;
    const radii = intensity.map((value, i) => (108 + value * 32 + (variant === 'discovery' ? 8 * Math.sin(i * Math.PI / 6) : 0)) * scale);
    return <path key={color} d={contour(radii)} fill={color} stroke={band === 0 ? '#7581d8' : 'none'} strokeWidth=".6" />;
  });
  return <svg viewBox="0 0 300 300" className={`thermal18-record thermal18-record-${variant}`} aria-hidden="true" focusable="false">
    {rings}<circle cx="150" cy="150" r="11" fill="#070b2a" />
  </svg>;
}
// A fixed 100-cell field represents the new/total artist proportion. A
// fraction of the final cell is filled, so the display never rounds a new
// artist into existence. Palette is ornamental; the occupied area is data.
function DiscoveryField({ found, total }: { found: number; total: number }) {
  const filled = total > 0 ? Math.max(0, Math.min(100, 100 * found / total)) : 0;
  return <div className="thermal18-discovery-field" aria-hidden="true">{Array.from({ length: 100 }, (_, i) => {
    const rank = (9 - Math.floor(i / 10)) * 10 + i % 10;
    const fraction = Math.max(0, Math.min(1, filled - rank));
    const colorIndex = Math.max(3, Math.min(8, 8 - Math.floor(6 * rank / Math.max(1, filled))));
    return <span key={i}><i style={{ width: `${fraction * 100}%`, backgroundColor: colors[colorIndex] }} /></span>;
  })}</div>;
}
function BarSpectrum() {
  return <span className="thermal18-spectrum" aria-hidden="true">{colors.slice(1).map(color => <i key={color} style={{ backgroundColor: color }} />)}</span>;
}
function ScanArt({ entry, mode = 'full' }: { entry: { title: string; cover?: string | null }; mode?: 'full' | 'split' | 'window' }) {
  return <div className="thermal18-scan-art" data-mode={mode} aria-hidden="true">
    {mode !== 'full' && <CoverArt className="thermal18-natural-cover" url={entry.cover ?? undefined} fallbackLetter={entry.title[0] ?? '?'} px={384} ariaHidden />}
    <CoverArt className="thermal18-false-cover" url={entry.cover ?? undefined} fallbackLetter={entry.title[0] ?? '?'} px={384} ariaHidden />
    <div className="thermal18-scan-texture" />
  </div>;
}
function OriginalCover({ entry, className = '' }: { entry: { title: string; cover?: string | null }; className?: string }) {
  return <CoverArt className={`thermal18-original ${className}`} url={entry.cover ?? undefined} fallbackLetter={entry.title[0] ?? '?'} px={160} ariaHidden />;
}

export function ThermalScene(props: YearSceneProps) {
  const { data, chapter, chapters, year, hasViewed, peak, clipChoice, number, month, t, open, selectClip } = props;
  if (!chapter) return <>
    <Palette />
    <div className="annual49hero thermal18-landing">
      <div className="thermal18-hero-heading"><span className="thermal18-kicker">{t('recap.yearKicker')}</span><h1>{t('recap.yearTitle', { year })}</h1></div>
      <div className="thermal18-hero-image" aria-hidden="true">
        <div className="thermal18-vinyl thermal18-vinyl-natural" />
        <div className="thermal18-vinyl thermal18-vinyl-scan" />
      </div>
      <div className="thermal18-hero-bottom"><BarSpectrum />
        {data.trackCount > 0 ? <button className="annual49button thermal18-start" onClick={() => open(chapters[0].id)}>{t(hasViewed ? 'annual.replay' : 'annual.begin')} <span aria-hidden="true">↗</span></button> : <p>{t('annual.empty')}</p>}
      </div>
    </div>
    {hasViewed && data.trackCount > 0 && <section className="annual49chapters thermal18-index"><h2>{t('annual.chapters')}</h2><div>{chapters.map((item, i) => <button key={item.id} data-tone={item.style} onClick={() => open(item.id)}><span className="thermal18-index-no" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><b>{item.label}</b><span aria-hidden="true">↗</span></button>)}</div></section>}
  </>;

  const entries = chapter.entries ?? [];
  const single = chapter.id === 'first' || chapter.id.startsWith('track-');
  const feature = chapter.id === 'albums' || chapter.id === 'artists';
  const metric = chapter.id === 'minutes' || chapter.id === 'discoveries';
  const rankedBars = chapter.id === 'eras' || chapter.id === 'genres';
  const header = <header className="thermal18-scene-heading"><h1>{chapter.label}</h1>{chapter.caption && <p>{chapter.caption}</p>}</header>;
  const rows = (items: typeof entries, offset = 0, artwork = false) => <ol className="thermal18-rows">{items.map((entry, i) => {
    const rowIndex = i + offset;
    return <li key={`${entry.title}-${rowIndex}`}><button type="button" disabled={!entry.track} aria-pressed={clipChoice === rowIndex} onClick={() => selectClip(rowIndex)}>
      <span className="thermal18-rank" aria-hidden="true">{String(rowIndex + 1).padStart(2, '0')}</span>
      {artwork && <OriginalCover entry={entry} />}
      <span className="thermal18-row-copy"><b>{entry.title}</b><small>{entry.caption}</small>{rankedBars && entry.weight !== undefined && <span className="thermal18-weight" aria-hidden="true"><i style={{ '--weight': `${Math.max(0, Math.min(100, entry.weight))}%` } as CSSProperties} /></span>}</span>
      {entry.track && <span className="thermal18-play" aria-hidden="true">▶</span>}
    </button></li>;
  })}</ol>;
  return <article className="annual49chapter thermal18-scene" data-chapter={chapter.id} aria-label={chapter.label}>
    <Palette />
    {single && entries[0] ? <>{header}<ScanArt entry={entries[0]} mode={chapter.id === 'first' ? 'split' : chapter.id === 'track-2' ? 'window' : 'full'} /><div className="thermal18-track-copy"><OriginalCover entry={entries[0]} /><div><h2>{entries[0].title}</h2><p>{entries[0].caption}</p></div></div><BarSpectrum /></> :
      metric ? <>{header}<div className="thermal18-metric-art">{chapter.id === 'discoveries' ? <DiscoveryField found={data.newArtists} total={data.uniqueArtists} /> : <HeatRecord values={data.annual?.months} variant="minute" />}<div className="thermal18-metric-copy"><strong className="thermal18-metric">{chapter.value}</strong>{chapter.id === 'discoveries' && <p>{t('annual.artists', { n: number(data.uniqueArtists) })}</p>}</div></div><BarSpectrum /></> :
      chapter.id === 'months' && data.annual ? <>{header}<strong className="thermal18-month-value">{chapter.value}</strong><div className="thermal18-months" role="group" aria-label={t('annual.months')}>{data.annual.months.map((minutes, i) => <div key={i} role="img" data-peak={i === peak} aria-label={`${month(i)}: ${t('annual.minutesCount', { n: number(minutes) })}`}><div className="thermal18-month-track"><i style={{ height: `${peak >= 0 && data.annual!.months[peak] > 0 ? Math.max(0, 100 * minutes / data.annual!.months[peak]) : 0}%` }} /></div><small aria-hidden="true">{month(i, 'short')}</small></div>)}</div><BarSpectrum /></> :
      feature && entries[0] ? <>{header}<div className="thermal18-feature"><ScanArt entry={entries[0]} mode={chapter.id === 'albums' ? 'window' : 'split'} /><button type="button" className="thermal18-feature-copy" disabled={!entries[0].track} aria-pressed={clipChoice === 0} onClick={() => selectClip(0)}><OriginalCover entry={entries[0]} /><span><b>{entries[0].title}</b><small>{entries[0].caption}</small></span>{entries[0].track && <span className="thermal18-play" aria-hidden="true">▶</span>}</button></div>{rows(entries.slice(1), 1, true)}</> :
      chapter.id === 'summary' ? <>{header}<div className="thermal18-summary"><div className="thermal18-summary-stamp"><strong>{year}</strong><HeatRecord values={data.annual?.months} variant="landing" /></div><div className="thermal18-summary-ranks"><section><h2>{t('recap.topArtists')}</h2><ol>{data.topArtists.slice(0, 5).map((artist, i) => <li key={i}>{artist.name}</li>)}</ol></section><section><h2>{t('recap.topSongs')}</h2><ol>{(data.annual?.topSongs.map(row => row.track) ?? data.topSongs).slice(0, 5).map((track, i) => <li key={i}>{track.title}</li>)}</ol></section></div><div className="thermal18-summary-facts"><section><h2>{t('recap.minutesL')}</h2><b>{number(data.minutes)}</b></section><section><h2>{t('recap.topGenres')}</h2><b>{data.topGenres[0]?.genre ?? '—'}</b></section></div><BarSpectrum /></div></> :
      <>{header}{chapter.value && <strong className="thermal18-rank-value">{chapter.value}</strong>}{rows(entries, 0, chapter.id === 'tracks')}<BarSpectrum /></>}
  </article>;
}
