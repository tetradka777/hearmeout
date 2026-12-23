'use client';
import { useApp } from '@/lib/AppContext';
import type { RatingRecord } from '@/lib/types';

type Props = { rating: RatingRecord; title: string; label: string };
// Use the same full-screen editor from history, diary and profile rather than
// maintaining a second rating flow with different handling of reviews/privacy.
export function QuickScore({ rating, title, label }: Props) {
  const { openAlbumRating } = useApp();
  if (typeof rating.isPrivate !== 'boolean' || !Array.isArray(rating.tags)) return <>{label}</>;
  return <button className="quick13" aria-label={'edit rating for ' + title + ', ' + rating.stars + ' out of 5'}
    onClick={() => openAlbumRating(rating.albumId)}>
    <i className="ic ic-star" aria-hidden="true" />{label}
  </button>;
}
