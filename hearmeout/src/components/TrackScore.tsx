'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { fmt1 } from '@/lib/numberFormat';
import { StarSlider } from './redesign/Stars';
import { invalidateJson, ownerVersion } from '@/lib/cachedJson';
import { serializeTrackWrite } from '@/lib/trackScoreWrites';

// A track's score in the album tracklist: your score (or a star to rate),
// your friends' average under it, and when open a slider that saves by
// itself a moment after you stop (like the now-playing bar).
export function TrackScoreButton({ mine, friends, open, onToggle }: { mine: number | null; friends: { avg: number; n: number } | null; open: boolean; onToggle: () => void }) {
  const { t } = useApp();
  return (
    <button className={`ts19${mine != null ? ' on' : ''}${open ? ' op' : ''}`} onClick={onToggle} aria-expanded={open} aria-label={mine != null ? t('track.yourScore', { score: fmt1(mine) }) : t('track.rate')}>
      <span className="v"><i className="ic ic-star" aria-hidden="true" />{mine != null ? fmt1(mine) : ''}</span>
      {friends && <small>{t('track.friendsAvg', { score: fmt1(friends.avg) })}</small>}
    </button>
  );
}

export function TrackScoreEditor({ albumId, trackNumber, title, mine, onSaved }: { albumId: string; trackNumber: number; title: string; mine: number | null; onSaved: () => void }) {
  const { t, showToast } = useApp();
  const [draft, setDraft] = useState(mine ?? 0);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [slow, setSlow] = useState(false);
  // Reopening during an earlier write must follow its authoritative refresh
  // until the user actually starts a new edit.
  const displayed = status === 'idle' ? mine ?? 0 : draft;
  const owner = useRef(ownerVersion());
  const mounted = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ value: number | null; rev: number } | null>(null);
  const revision = useRef(0);
  const flushRef = useRef<() => void>(() => {});

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const job = pending.current;
    pending.current = null;
    const generation = owner.current;
    if (!job || generation !== ownerVersion()) return;
    const key = JSON.stringify([generation, albumId, trackNumber]);
    void serializeTrackWrite(key, async () => {
      if (generation !== ownerVersion()) return false;
      const res = await fetch('/api/track-ratings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // Do not abort the transport merely to update the UI: the server may
        // still finish a sent mutation, so the next write waits for its reply.
        body: JSON.stringify({ albumId, trackNumber, title, stars: job.value }),
      }).catch(() => null);
      return res?.ok === true;
    }).then(ok => {
      if (generation !== ownerVersion()) return;
      if (ok) {
        invalidateJson('/api/track-ratings?albumId=' + encodeURIComponent(albumId));
        onSaved();
      }
      if (mounted.current && job.rev === revision.current) setStatus(ok ? 'saved' : 'error');
      else if (!mounted.current && !ok && job.rev === revision.current) showToast(t('track.saveFailed'));
    });
  }

  // A quick tap followed by closing the editor still saves the score. Do
  // not discard a debounced change just because its UI has gone away.
  useLayoutEffect(() => { flushRef.current = flush; });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; flushRef.current(); };
  }, []);

  useEffect(() => {
    if (status !== 'saving') return;
    const timeout = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timeout);
  }, [status]);

  function change(value: number | null, immediate = false) {
    setDraft(value ?? 0);
    setSlow(false);
    setStatus('saving');
    pending.current = { value, rev: ++revision.current };
    if (timer.current) clearTimeout(timer.current);
    if (immediate) flush();
    else timer.current = setTimeout(() => flushRef.current(), 500);
  }
  return (
    <div className="tse19">
      <StarSlider value={displayed} onChange={change} size={26} />
      <b className="num">{displayed ? fmt1(displayed) : '–'}</b>
      {(mine != null || displayed > 0) && <button className="btn ghost" onClick={() => change(null, true)}>{t('track.clear')}</button>}
      <small className="track16-feedback">{t('rate.scorePublic')}</small>
      {status !== 'idle' && <div className="track16-feedback" role={status === 'error' ? 'alert' : 'status'}>
        <span>{status === 'saving' ? t(slow ? 'track.stillSaving' : 'rate.saving') : status === 'saved' ? t(draft ? 'track.saved' : 'track.cleared') : t('track.saveFailed')}</span>
        {status === 'error' && <button className="btn ghost" onClick={() => change(draft || null, true)}>{t('crash.retry')}</button>}
      </div>}
    </div>
  );
}
