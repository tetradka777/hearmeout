'use client';

import { useApp } from '@/lib/AppContext';
import { useArtistPhoto } from '@/lib/artistPhotos';
import { PINNED } from '@/lib/risingArtists';
import { useNearViewport } from '@/lib/useNearViewport';
import { useOpenArtist } from './ui/ArtistName';
import { CoverArt } from './ui/CoverArt';
import { Shelf } from './ui/SuperCards';

function EditorialArtist({ name, id }: typeof PINNED[number]) {
  const { t } = useApp();
  const openArtist = useOpenArtist();
  const [ref, near] = useNearViewport<HTMLDivElement>();
  const photo = useArtistPhoto(name, near, id);
  return (
    <div ref={ref} className="ab23 material60caption">
      <button type="button" className="im" aria-label={t('artist.openNamed', { name })}
        onClick={() => openArtist(name, id)}>
        <CoverArt as="span" url={photo ?? undefined} fallbackLetter={name[0]} className="cov" px={200} ariaHidden />
        <span className="tx"><span className="tt"><span>{name}</span></span></span>
      </button>
    </div>
  );
}

export function RisingArtists() {
  const { t } = useApp();
  if (!PINNED.length) return null;
  return (
    <Shelf title={t('catalog.obscureArtists')} className="editorial37">
      {PINNED.map(artist => <EditorialArtist key={artist.id} {...artist} />)}
    </Shelf>
  );
}
