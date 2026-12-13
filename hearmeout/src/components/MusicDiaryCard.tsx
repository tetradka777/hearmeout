'use client';

import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';

export function MusicDiaryCard({ userId }: { userId?: string }) {
  const { me, t, openDiary } = useApp();
  const shared = !!userId && userId !== me?.id;
  const { data } = useCachedJson<{ total: number }>(me && !shared ? '/api/diary?summary=1' : null);
  if (!me) return null;
  return <button className="journal50" onClick={() => openDiary(undefined, shared ? userId : undefined)}>
    <span className="empty50icon"><i className="ic ic-note" aria-hidden="true" /></span>
    <span><b>{t('diary.title')}</b><small>{shared ? t('diary.openShared') : data?.total ? t('diary.count', { n: data.total }) : t('diary.start')}</small></span>
    <i className="ic ic-chev" aria-hidden="true" />
  </button>;
}
