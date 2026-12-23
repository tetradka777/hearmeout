'use client';

import { useState } from 'react';
import { albumReviewsUrl, useAlbumJsonState } from '@/lib/useAlbumJson';
import { useApp } from '@/lib/AppContext';
import { ReviewCard } from './ui/SuperCards';
import { Loading } from './ui/Loading';
import type { AlbumReview } from '@/lib/types';

type ReviewWithTime = AlbumReview & { createdAt: string; tags?: string[] };

export function AlbumReviews({ albumId, refreshToken }: { albumId: string; refreshToken: number }) {
  const { t } = useApp();
  // Server-side: skips private ratings and respects "Public reviews".
  const { data, failed, reload } = useAlbumJsonState<{ reviews: ReviewWithTime[] }>(albumReviewsUrl(albumId), refreshToken);
  const [retrying, setRetrying] = useState(false);
  const reviews = Array.isArray(data?.reviews) && data.reviews.every(r => r && typeof r.user?.name === 'string'
    && typeof r.review === 'string' && Number.isFinite(r.stars) && (r.tags == null || Array.isArray(r.tags))) ? data.reviews : null;

  if (reviews === null && (failed || data != null)) return <div className="album15-review-error" role="status"><p>{t('generic.loadError')}</p><button className="btn" disabled={retrying} aria-busy={retrying} onClick={async () => { setRetrying(true); try { await reload(); } finally { setRetrying(false); } }}>{t('crash.retry')}</button></div>;
  if (reviews === null) return <Loading shape="review" />;
  if (!reviews.length) return <p className="muted">{t('reviews.empty')}</p>;

  return (
    <div className="stack">
      {reviews.map((r, i) => (
        <ReviewCard key={i} user={r.user} createdAt={r.createdAt} stars={r.stars} review={r.review} tags={r.tags} albumId={albumId} showAlbum={false} clamp={false} />
      ))}
    </div>
  );
}
