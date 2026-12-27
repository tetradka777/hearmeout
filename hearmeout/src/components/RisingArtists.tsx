'use client';

import { useApp } from '@/lib/AppContext';
import { PINNED } from '@/lib/risingArtists';
import { useOpenArtist } from './ui/ArtistName';
import { ArtistShelfCard, Shelf } from './ui/SuperCards';

export function RisingArtists() {
  const { t } = useApp();
  const openArtist = useOpenArtist();
  if (!PINNED.length) return null;
  return (
    <Shelf title={t('catalog.obscureArtists')} className="editorial37">
      {PINNED.map(({ name, id }) => (
        <ArtistShelfCard key={id} name={name} id={id} onClick={() => openArtist(name, id)} />
      ))}
    </Shelf>
  );
}
