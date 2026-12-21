'use client';
import { useScopedState } from '@/lib/useScopedState';

import { useSyncExternalStore, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSheet } from '@/lib/useSheet';
import { usePanelFocus } from '@/lib/usePanelFocus';
import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import { useAlbums } from '@/lib/useAlbum';
import { fmt1 } from '@/lib/numberFormat';
import type { QueueAlbum } from '@/app/api/rate-queue/route';
import { CoverArt } from './ui/CoverArt';
import { ArtistName } from './ui/ArtistName';
import { CloseIcon } from './ui/Icons';
import { StarSlider } from './redesign/Stars';
import { useMediaSurface } from '@/lib/imageColor';

// Albums skipped in the queue, per account in this browser: they don't come
// back next time (a skip isn't a score).
const skipKey = (id: string) => `hmo-rq-skip:${id}`;
function readSkipped(id: string): string[] {
  try { return JSON.parse(localStorage.getItem(skipKey(id)) || '[]'); } catch { return []; }
}
function writeSkipped(id: string, ids: string[]) {
  try { localStorage.setItem(skipKey(id), JSON.stringify(ids.slice(-500))); } catch { /* private mode */ }
}

function subscribeSkips(update: () => void) {
  window.addEventListener('hmo-rq-skip', update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener('hmo-rq-skip', update);
    window.removeEventListener('storage', update);
  };
}

// Your most played albums that still have no score, minus the ones you rated
// or skipped: what the queue shows.
export function useRateQueue(): QueueAlbum[] {
  const { me, myRatings, albums } = useApp();
  const { data } = useCachedJson<QueueAlbum[]>(me ? '/api/rate-queue' : null);
  const raw = useSyncExternalStore(subscribeSkips, () => {
    try { return me && localStorage.getItem(skipKey(me.id)); } catch { return null; }
  }, () => null);
  return useMemo(() => {
    const rated = new Set<string>();
    for (const r of myRatings) {
      rated.add(r.albumId);
      const sp = albums.find((a) => a.id === r.albumId)?.spotifyId;
      if (sp) rated.add(sp);
    }
    let skipped: unknown;
    try { skipped = JSON.parse(raw || '[]'); } catch { skipped = []; }
    const skip = new Set(Array.isArray(skipped) ? skipped : []);
    return (data || []).filter((q) => !rated.has(q.albumId) && !skip.has(q.albumId));
  }, [data, myRatings, albums, raw]);
}

// One album at a time, big: how much you played it, a slider, save → the
// next one; skip moves on without a score.
export function RateQueueModal({ onClose }: { onClose: () => void }) {
  const { t, me, publishRating, openAlbum, spotifyCovers } = useApp();
  const queue = useRateQueue();
  const [total] = useState(() => queue.length);
  const [done, setDone] = useState(0);
  const [draft, setDraft] = useScopedState(queue[0]?.albumId, 0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useScopedState(queue[0]?.albumId, false);
  const current = queue[0];
  // The current album and the next two, so their covers are ready.
  const known = useAlbums(queue.slice(0, 3).map((q) => q.albumId));
  const album = current ? known.find((k) => k.id === current.albumId)?.album : undefined;

  const { dismiss, handle } = useSheet(onClose);
  const panel = usePanelFocus(dismiss);

  const save = async () => {
    if (!current || !draft || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (await publishRating(current.albumId, draft, '')) setDone((n) => n + 1);
      else setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const skip = () => {
    if (!current || !me) return;
    writeSkipped(me.id, [...readSkipped(me.id), current.albumId]);
    window.dispatchEvent(new Event('hmo-rq-skip'));
  };

  if (typeof document === 'undefined' || !document.querySelector('.rd')) return null;
  return createPortal(
    <div className="modalbg" onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className="modal tile rq19" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="rqt">
        <div className="hd" {...handle}>
          <h2 id="rqt">{t('queue.title')}</h2>
          <button className="ib" onClick={dismiss} aria-label={t('recap.close')}><CloseIcon /></button>
        </div>
        {current ? (
          <>
            <p className="pg">{t('queue.progress', { done, left: queue.length })}</p>
            <button className="cvb" onClick={() => { onClose(); openAlbum(current.albumId); }} aria-label={album?.title || t('queue.title')}>
              <CoverArt url={spotifyCovers[current.albumId] || album?.cover} fallbackLetter={(album?.artist || '?')[0]} className="cov" px={300} style={{ width: '100%', aspectRatio: '1' }} />
            </button>
            <b className="tt">{album?.title ?? '…'}</b>
            {album && <span className="ar"><ArtistName name={album.artist} id={album.artistId} size={18} /></span>}
            <small className="pl">{t('queue.played', { n: current.plays, h: fmt1(current.minutes / 60) })}</small>
            <div className="sl">
              <StarSlider value={draft} onChange={setDraft} size={36} />
              <b className="num">{draft ? fmt1(draft) : '–'}</b>
            </div>
            {failed && <p className="queueError92" role="alert">{t('toast.ratingSaveFailed')}</p>}
            <div className="acts">
              <button className="btn" aria-busy={busy} disabled={!draft || busy} onClick={save}>{t('queue.save')}</button>
              <button className="btn ghost" disabled={busy} onClick={skip}>{t('queue.skip')}</button>
            </div>
          </>
        ) : (
          <div className="end">
            <i className="ic ic-check" aria-hidden="true" />
            <b>{total || done ? t('queue.allDone', { n: done }) : t('queue.empty')}</b>
            <button className="btn" onClick={dismiss}>{t('queue.close')}</button>
          </div>
        )}
      </div>
    </div>,
    document.querySelector('.rd')!,
  );
}

// Home: "N played albums are waiting for a score" when there are some.
export function RateQueueCard() {
  const { t, spotifyCovers } = useApp();
  const queue = useRateQueue();
  const [open, setOpen] = useState(false);
  const known = useAlbums(queue.slice(0, 3).map((q) => q.albumId));
  const covers = known.map(({ album }) => spotifyCovers[album.id] || album.cover);
  const material = useMediaSurface(covers.find(Boolean), 320);
  if (!queue.length && !open) return null;
  return (
    <>
      <button aria-label={t('queue.cardTitle', { n: queue.length })} hidden={!queue.length} className="tile rqc19 t-material58 material60dark material60blur" style={material.style} data-material-pending={material.pending || undefined} onClick={() => setOpen(true)}>
        <span className="cvs" aria-hidden="true">
          {known.map(({ id, album }, i) => <CoverArt key={id} url={covers[i]} fallbackLetter={album.artist[0] || '?'} className="cov" px={120} style={{ width: 56, height: 56 }} />)}
        </span>
        <span className="g">
          <b>{t('queue.cardTitle', { n: queue.length })}</b>
        </span>
        <span className="op">{t('queue.start')} →</span>
      </button>
      {open && <RateQueueModal onClose={() => setOpen(false)} />}
    </>
  );
}
