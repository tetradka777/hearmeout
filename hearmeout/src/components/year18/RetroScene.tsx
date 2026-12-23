'use client';

import type { ReactNode } from 'react';
import { CoverArt } from '../ui/CoverArt';
import type { YearSceneProps } from './types';

function WindowTitle({ path, index }: { path: string; index?: number }) {
  return <div className="retro18-title">
    <span className="retro18-file-icon" aria-hidden="true" />
    <span>{path}</span>
    {index !== undefined && <span className="retro18-address" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
    <span className="retro18-window-mark" aria-hidden="true"><i /><i /></span>
  </div>;
}

function RecordIcon({ kind = 'record' }: { kind?: 'record' | 'folder' | 'clock' }) {
  return <span aria-hidden="true" className={'retro18-icon retro18-icon-' + kind}><i /></span>;
}

function WindowFooter({ children }: { children: ReactNode }) {
  return <div className="retro18-status">{children}<span className="retro18-grip" aria-hidden="true" /></div>;
}

export function RetroScene(props: YearSceneProps) {
  const { data, chapter, chapters, year, index, hasViewed, peak, clipChoice, number, month, t, open, selectClip } = props;
  const annual = data.annual;
  if (!chapter) {
    return <div className="annual49landing retro18-desktop">
      <section className="annual49hero retro18-boot">
        <WindowTitle path={'hearmeout / ' + year} />
        <div className="retro18-boot-content">
          <div className="retro18-boot-copy">
            <span className="retro18-kicker"><RecordIcon />{t('recap.yearKicker')}</span>
            <h1>{t('recap.yearTitle', { year })}</h1>
            {data.trackCount > 0
              ? <button className="annual49button retro18-start" onClick={() => open(chapters[0].id)}><span aria-hidden="true">▶</span>{t(hasViewed ? 'annual.replay' : 'annual.begin')}</button>
              : <p>{t('annual.empty')}</p>}
          </div>
          <div className="retro18-monitor">
            <div className="retro18-screen"><div className="annual49hero-vinyl" aria-hidden="true" /></div>
            <div className="retro18-monitor-foot"><span aria-hidden="true" /><b>HMO / {year}</b><span aria-hidden="true">▰▰▰</span></div>
          </div>
        </div>
        <WindowFooter><span>{year} / {t('annual.chapters')}</span><b>{String(chapters.length).padStart(2, '0')}</b></WindowFooter>
      </section>
      {hasViewed && data.trackCount > 0 && <section className="annual49chapters retro18-complete">
        <WindowTitle path={t('annual.chapters')} />
        <h2>{t('annual.chapters')}</h2>
        <div>{chapters.map((item, i) => <button key={item.id} onClick={() => open(item.id)}>
          <RecordIcon kind={item.id === 'summary' ? 'folder' : 'record'} /><b>{item.label}</b><small aria-hidden="true">{String(i + 1).padStart(2, '0')}</small>
        </button>)}</div>
      </section>}
    </div>;
  }

  const entries = chapter.entries ?? [];
  const first = entries[0];
  const single = chapter.id === 'first' || chapter.id.startsWith('track-');
  const top = annual?.topSongs.map(row => row.track) ?? data.topSongs;
  const chart = chapter.id === 'months' && annual && peak >= 0;
  const counter = chapter.id === 'minutes' || chapter.id === 'discoveries';

  return <article className="annual49chapter retro18-window" data-chapter={chapter.id} aria-label={chapter.label} key={chapter.id}>
    <WindowTitle path={chapter.label} index={index} />
    <div className="retro18-workspace">
      {single && first ? <div className="retro18-track">
        <div className="retro18-track-art">
          <div className="retro18-track-label" aria-hidden="true"><span>{chapter.id === 'first' ? '01' : '#' + chapter.id.slice(6)}</span><RecordIcon /></div>
          <CoverArt url={first.cover ?? undefined} fallbackLetter={first.title[0] ?? '?'} className="retro18-art" px={320} ariaHidden />
        </div>
        <div className="retro18-track-copy">
          <h1>{chapter.label}</h1>
          <div className="retro18-track-readout">
            <h2>{first.title}</h2><p>{first.caption}</p>
          </div>
          {chapter.caption && <p className="retro18-note">{chapter.caption}</p>}
          <div className="retro18-groove" aria-hidden="true"><RecordIcon /><i /><i /><i /></div>
        </div>
      </div> : counter ? <div className="retro18-counter">
        <div className="retro18-counter-top"><RecordIcon kind={chapter.id === 'minutes' ? 'clock' : 'folder'} /><h1>{chapter.label}</h1></div>
        <div className="retro18-display">
          <strong>{chapter.value}</strong>
          <span aria-hidden="true" className="retro18-display-cursor" />
        </div>
        {chapter.caption && <p className="retro18-note">{chapter.caption}</p>}
        {chapter.id === 'minutes' && annual && <div className="retro18-counter-viz">
          <div className="retro18-viz-heading"><b>{year}</b><span>{month(0, 'short')} — {month(11, 'short')}</span></div>
          <div className="retro18-spectrum" role="group" aria-label={t('annual.minutes')}>
            {annual.months.map((minutes, i) => <span key={i} role="img" aria-label={month(i) + ': ' + t('annual.minutesCount', { n: number(minutes) })}>
              <i style={{ height: Math.max(0, Math.min(100, 100 * minutes / (Math.max(...annual.months) || 1))) + '%' }} />
            </span>)}
          </div>
        </div>}
        {chapter.id === 'discoveries' && data.uniqueArtists > 0 && data.newArtists >= 0 && data.newArtists <= data.uniqueArtists && <div className="retro18-counter-viz retro18-discovery-viz">
          <div className="retro18-viz-heading"><b>{t('annual.artists', { n: number(data.uniqueArtists) })}</b><span>{number(Math.round(100 * data.newArtists / data.uniqueArtists))}%</span></div>
          <div className="retro18-blocks" role="img" aria-label={chapter.label + ': ' + number(data.newArtists) + ' / ' + number(data.uniqueArtists)}>
            {Array.from({ length: 100 }, (_, i) => <i key={i} data-filled={i < Math.round(100 * data.newArtists / data.uniqueArtists)} />)}
          </div>
        </div>}
      </div> : chart ? <div className="retro18-chart">
        <h1>{chapter.label}</h1>
        <div className="retro18-chart-lead"><strong>{chapter.value}</strong><p>{chapter.caption}</p></div>
        <div className="retro18-plot" role="group" aria-label={chapter.label}>{annual.months.map((minutes, i) =>
          <div key={i} data-peak={i === peak} className="retro18-column" role="img" aria-label={month(i) + ': ' + t('annual.minutesCount', { n: number(minutes) })}>
            <div><i style={{ height: Math.max(0, Math.min(100, 100 * minutes / (annual.months[peak] || 1))) + '%' }} /></div>
            <small aria-hidden="true">{month(i, 'short')}</small>
          </div>)}</div>
      </div> : chapter.id === 'summary' ? <div className="retro18-summary">
        <div className="retro18-printhead"><RecordIcon /><h1>{chapter.label}</h1><strong>{year}</strong></div>
        <div className="retro18-paper">
          <div className="retro18-summary-ranks">
            <section><h2>{t('recap.topArtists')}</h2><ol>{data.topArtists.map((row, i) => <li key={i}>{row.name}</li>)}</ol></section>
            <section><h2>{t('recap.topSongs')}</h2><ol>{top.slice(0, 5).map((row, i) => <li key={i}>{row.title}</li>)}</ol></section>
          </div>
          <div className="retro18-summary-total"><section><h2>{t('recap.minutesL')}</h2><b>{number(data.minutes)}</b></section><section><h2>{t('recap.topGenres')}</h2><b>{data.topGenres[0]?.genre ?? '—'}</b></section></div>
          <p>hearmeoutt.art / {year}</p>
        </div>
      </div> : <div className="retro18-library">
        <div className="retro18-library-lead">
          <RecordIcon kind="folder" /><div><h1>{chapter.label}</h1>{chapter.value && <strong>{chapter.value}</strong>}{chapter.caption && <p>{chapter.caption}</p>}</div>
        </div>
        <ol className={'retro18-rows' + (chapter.id === 'albums' || chapter.id === 'artists' ? ' retro18-catalog' : '')}>{entries.map((row, i) => <li key={i}>
          <button type="button" disabled={!row.track} aria-pressed={clipChoice === i} onClick={() => selectClip(i)}>
            <small className="retro18-rank">{String(i + 1).padStart(2, '0')}</small>
            {(chapter.id === 'albums' || chapter.id === 'artists' || chapter.id === 'tracks' || row.cover) && <CoverArt as="span" url={row.cover ?? undefined} fallbackLetter={row.title[0] ?? '?'} className="retro18-thumbnail" px={128} ariaHidden />}
            <span className="retro18-row-copy"><b>{row.title}</b><small>{row.caption}</small>
              {row.weight !== undefined && <span className="retro18-meter" aria-hidden="true"><i style={{ width: Math.max(0, Math.min(100, row.weight)) + '%' }} /></span>}
            </span>
            {row.track && <span className="retro18-play-glyph" aria-hidden="true">▶</span>}
          </button>
        </li>)}</ol>
      </div>}
    </div>
    <WindowFooter><span>{year} / {t('annual.chapters')}</span><b>{String(index + 1).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}</b></WindowFooter>
  </article>;
}
