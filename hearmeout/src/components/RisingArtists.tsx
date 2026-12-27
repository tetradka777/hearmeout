'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { PINNED } from '@/lib/risingArtists';
import { ArtistAvatar, useOpenArtist } from './ui/ArtistName';

// Column order matches the curated list and keyboard traversal.
export function RisingArtists() {
  const { t } = useApp();
  const openArtist = useOpenArtist();
  const listId = useId();
  const rail = useRef<HTMLOListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    const update = () => {
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    };
    const resize = new ResizeObserver(update);
    resize.observe(row);
    if (row.firstElementChild) resize.observe(row.firstElementChild);
    row.addEventListener('scroll', update, { passive: true });
    update();
    return () => { resize.disconnect(); row.removeEventListener('scroll', update); };
  }, []);
  const move = (direction: number) => {
    const row = rail.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * 0.78 });
  };
  if (!PINNED.length) return null;
  return (
    <section className="sh14 hive36" aria-label={t('catalog.obscureArtists')}>
      <div className="hd">
        <h2>{t('catalog.obscureArtists')}</h2>
        <div className="hive36Nav" hidden={edges.start && edges.end}>
          {[-1, 1].map(dir => <button type="button" key={dir} aria-controls={listId}
            aria-label={t(dir < 0 ? 'onboarding.back' : 'onboarding.next')}
            disabled={dir < 0 ? edges.start : edges.end} onClick={() => move(dir)}>
            <i className="ic ic-chev" aria-hidden="true" />
          </button>)}
        </div>
      </div>
      <ol className="hrow hive36Grid" ref={rail} id={listId}>
        {PINNED.map(artist => (
          <li key={artist.id} data-motion-card="">
            <button type="button" aria-label={t('artist.openNamed', { name: artist.name })}
              onClick={() => openArtist(artist.name, artist.id)}>
              <ArtistAvatar name={artist.name} id={artist.id} size={144} />
              <span className="hive36Name">{artist.name}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
