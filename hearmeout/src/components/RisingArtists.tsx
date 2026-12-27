'use client';

import { useId, useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { PINNED } from '@/lib/risingArtists';
import { ArtistAvatar, useOpenArtist } from './ui/ArtistName';

const PREVIEW_COUNT = 6;

// A conventional ranked list, in exactly the editorial order. The rank is
// the owner's selection order, not a computed popularity score.
export function RisingArtists() {
  const { t } = useApp();
  const openArtist = useOpenArtist();
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (!PINNED.length) return null;
  const items = expanded ? PINNED : PINNED.slice(0, PREVIEW_COUNT);
  return (
    <section className="sh14 editorial33" aria-label={t('catalog.obscureArtists')}>
      <div className="hd"><h2>{t('catalog.obscureArtists')}</h2></div>
      <ol className="editorial33List" id={listId}>
        {items.map((artist, index) => (
          <li key={artist.id}>
            <button type="button" className="editorial33Row" aria-label={t('artist.openNamed', { name: artist.name })} onClick={() => openArtist(artist.name, artist.id)}>
              <span className="editorial33Place" aria-hidden="true">{index + 1}</span>
              <ArtistAvatar name={artist.name} id={artist.id} size={44} />
              <span className="editorial33Name">{artist.name}</span>
              <i className="ic ic-chev" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      {PINNED.length > PREVIEW_COUNT && <button className="editorial33More" type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(value => !value)}>
        {expanded ? t('stats.recentShowLess') : t('catalog.showAll', { n: PINNED.length })}
        <i className="ic ic-chev" aria-hidden="true" />
      </button>}
    </section>
  );
}
