'use client';
import { useScopedState } from '@/lib/useScopedState';
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useSheet } from '@/lib/useSheet';
import { usePanelFocus } from '@/lib/usePanelFocus';
import { useApp } from '@/lib/AppContext';
import { ownerVersion, useCachedJson } from '@/lib/cachedJson';
import { parseQueueSkips, queueFocus, unratedQueue } from '@/lib/rateQueueState';
import { useAlbums } from '@/lib/useAlbum';
import { fmt1 } from '@/lib/numberFormat';
import { useStartupReady } from '@/lib/startupReadiness';
import type { QueueAlbum } from '@/app/api/rate-queue/route';
import { CoverArt } from './ui/CoverArt';
import { CloseIcon } from './ui/Icons';
import { StarSlider } from './redesign/Stars';

const skipKey = (id: string) => `hmo-rq-skip:${id}`;
function readSkipped(id: string): string[] {
  try { return parseQueueSkips(localStorage.getItem(skipKey(id))); } catch { return []; }
}
function writeSkipped(id: string, ids: string[]) {
  try { localStorage.setItem(skipKey(id), JSON.stringify(ids.slice(-500))); } catch { /* private mode */ }
}
function subscribeSkips(update: () => void) {
  window.addEventListener('hmo-rq-skip', update);
  window.addEventListener('storage', update);
  return () => { window.removeEventListener('hmo-rq-skip', update); window.removeEventListener('storage', update); };
}
function useRateQueueState(enabled = true) {
  const { me, myRatings, albums, ratingsStatus } = useApp();
  const url = enabled && me && ratingsStatus === 'ready' ? '/api/rate-queue' : null;
  const { data, failed, reload } = useCachedJson<QueueAlbum[]>(url, { maxAgeMs: 120000 });
  const raw = useSyncExternalStore(subscribeSkips, () => {
    try { return me && localStorage.getItem(skipKey(me.id)); } catch { return null; }
  }, () => null);
  const queue = useMemo(() => ratingsStatus === 'ready'
    ? unratedQueue(data || [], myRatings, albums, parseQueueSkips(raw))
    : [], [data, myRatings, albums, raw, ratingsStatus]);
  return { queue, loading: !failed && (!enabled || ratingsStatus === 'pending' || (ratingsStatus === 'ready' && data == null)), failed, reload };
}
export function useRateQueue(): QueueAlbum[] {
  const ready = useStartupReady();
  return useRateQueueState(ready).queue;
}

const PAGE = 6;
export function RateQueueModal({ onClose }: { onClose: () => void }) {
  const { t, me, publishRating, openAlbum, spotifyCovers, ratingsStatus, retryRatings } = useApp();
  const { queue: serverQueue, loading: queueLoading, failed: queueFailed, reload: reloadQueue } = useRateQueueState();
  const [removed, setRemoved] = useScopedState<string[]>(me?.id, []);
  const [selection, setSelection] = useScopedState<{ id: string | null; order: string[] } | null>(me?.id, null);
  const [visibleCount, setVisibleCount] = useScopedState(me?.id, PAGE);
  const [done, setDone] = useScopedState(me?.id, 0);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const queue = useMemo(() => serverQueue.filter(q => !removed.includes(q.albumId)), [serverQueue, removed]);
  const ids = useMemo(() => queue.map(q => q.albumId), [queue]);
  // Remember the order the user actually chose from, including across
  // a background refresh or a concurrent save from another tab.
  const activeId = queueFocus(ids, selection?.id ?? null, selection?.order ?? []);
  const setSelected = (id: string | null) => setSelection({ id, order: ids });
  const current = queue.find(q => q.albumId === activeId);
  const [draft, setDraft] = useScopedState(activeId, 0);
  const shown = queue.slice(0, Math.max(visibleCount, activeId ? ids.indexOf(activeId) + 1 : 0));
  const known = useAlbums(shown.map(q => q.albumId));
  const byId = new Map(known.map(x => [x.id, x.album]));
  const album = activeId ? byId.get(activeId) : undefined;
  const { dismiss } = useSheet(onClose);
  const panel = usePanelFocus(dismiss);
  const focusRow = (id: string | null) => {
    if (!id) return;
    requestAnimationFrame(() => {
      const row = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[data-queue-id]') || []).find(b => b.dataset.queueId === id);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  };
  const advance = (id: string) => {
    const next = queueFocus(ids.filter(i => i !== id), id, ids);
    setSelected(next);
    setRemoved(rows => [...rows, id]);
    focusRow(next);
  };
  const save = async () => {
    if (!current || !album || !draft || pending.current || ratingsStatus !== 'ready') return;
    const generation = ownerVersion(), id = current.albumId;
    pending.current = true;
    setBusy(true);
    setFailedId(null);
    try {
      if (await publishRating(id, draft, '', [], 'public', false, true)) {
        if (generation !== ownerVersion()) return;
        advance(id);
        setDone(n => n + 1);
      } else if (generation === ownerVersion()) setFailedId(id);
    } finally { pending.current = false; setBusy(false); }
  };
  const skip = () => {
    if (!current || !me || pending.current) return;
    advance(current.albumId);
    writeSkipped(me.id, [...readSkipped(me.id), current.albumId]);
    window.dispatchEvent(new Event('hmo-rq-skip'));
  };
  const target = typeof document === 'undefined' ? null : document.querySelector('.rd');
  if (!target) return null;
  return createPortal(
    <div className="modalbg rq27overlay" onClick={e => { if(e.target === e.currentTarget) dismiss(); }}>
      <div className="modal tile rq27" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="rqt">
        <header className="rq27head">
          <div><h2 id="rqt">{t('queue.title')}</h2><p>{t('queue.progress', { done, left: queue.length })}</p></div>
          <button className="ib" onClick={dismiss} aria-label={t('queue.close')}><CloseIcon /></button>
        </header>
        {ratingsStatus !== 'ready' || queueLoading || queueFailed ? (
          <div className="rq27empty" role="status">
            {ratingsStatus === 'failed' || queueFailed ? <><b>{t('generic.loadError')}</b><button className="btn" onClick={ratingsStatus === 'failed' ? retryRatings : reloadQueue}>{t('crash.retry')}</button></> : <>
              <span className="sr">{t('app.loading')}</span>
              <div className="rq27list rq27wait" aria-hidden="true">{Array.from({length: 4}, (_,i) => <div key={i} className="rq27row"><i/><span><b/><small/></span><i/></div>)}</div>
            </>}
          </div>
        ) : !queue.length ? (
          <div className="rq27empty" role="status"><i className="ic ic-check" aria-hidden="true"/><h3>{done || removed.length ? t('queue.allDone', {n: done}) : t('queue.empty')}</h3><button className="btn" onClick={dismiss}>{t('queue.close')}</button></div>
        ) : (
          <>
            <div className="rq27progress" aria-hidden="true"><i style={{transform: `scaleX(${done/Math.max(1,queue.length+done)})`}}/></div>
            <div className="rq27list">
              {shown.map(q => {
                const a = byId.get(q.albumId);
                const active = q.albumId === activeId;
                return <article className={`rq27item${active ? ' is-selected' : ''}`} key={q.albumId}>
                  <button className="rq27row" data-queue-id={q.albumId} disabled={busy} aria-expanded={active} onClick={() => setSelected(q.albumId)}>
                    <CoverArt url={spotifyCovers[q.albumId] || a?.cover} fallbackLetter={a?.artist[0] || ''} className="cov" px={64} style={{width:64,height:64}}/>
                    <span className="rq27meta"><b>{a?.title || t('app.loading')}</b><small>{a?.artist || t('queue.played', {n:q.plays,h:fmt1(q.minutes/60)})}</small>{a && <small className="rq27plays">{t('queue.played', {n:q.plays,h:fmt1(q.minutes/60)})}</small>}</span>
                    <span className="rq27action">{active ? '★' : t('queue.start')}</span>
                  </button>
                  {active && <div className="rq27editor">
                    <div className="rq27score"><button className="rq27step" disabled={busy || !album || draft <= .1} aria-label="-0.1" onClick={() => setDraft(Math.max(.1,Math.round((draft-.1)*10)/10))}>−</button>
                      <output aria-live="polite">{draft ? fmt1(draft) : '–'}<small> / 5</small></output>
                      <button className="rq27step" disabled={busy || !album || draft >= 5} aria-label="+0.1" onClick={() => setDraft(Math.min(5,Math.round((draft+.1)*10)/10))}>+</button>
                    </div>
                    <div className="rq27slider"><StarSlider value={draft} onChange={setDraft} size={36} disabled={busy || !album}/></div>
                    {failedId === q.albumId && <p className="queueError92" role="alert">{t('toast.ratingSaveFailed')}</p>}
                    <div className="rq27controls">
                      <button className="btn ghost" onClick={skip} disabled={busy}>{t('queue.skip')}</button>
                      <button className="btn" aria-busy={busy} disabled={!draft || busy || !album} onClick={save}>{busy ? t('rate.saving') : t('queue.save')}</button>
                      {a && <button className="rq27detail" disabled={busy} onClick={() => { onClose(); openAlbum(q.albumId); }}>{t('recap.friendOpen')} ↗</button>}
                    </div>
                  </div>}
                </article>;
              })}
              {shown.length < queue.length && <button className="btn ghost rq27more" onClick={() => setVisibleCount(n => n + PAGE)}>{t('queue.more')} +{Math.min(PAGE,queue.length-shown.length)}</button>}
            </div>
          </>
        )}
      </div>
    </div>, target
  );
}

export function RateQueueCard() {
  const { t, ratingsStatus } = useApp();
  const ready = useStartupReady();
  const { queue, loading, failed, reload } = useRateQueueState(ready);
  const [open, setOpen] = useState(false);
  if (!queue.length && !open && !loading && !failed) return null;
  return <>
    {queue.length > 0 ? <button className="tile rq27teaser" aria-label={t('queue.cardTitle', {n:queue.length})} onClick={e => { e.currentTarget.focus({preventScroll:true}); setOpen(true); }}>
      <span className="rq27count">{queue.length}<small>★</small></span><span className="rq27teasertext"><b>{t('queue.title')}</b><small>{t('queue.cardTitle',{n:queue.length})}</small></span><span className="rq27pill">{t('queue.start')} <span aria-hidden="true">→</span></span>
    </button> : loading && ratingsStatus !== 'failed' ? <div className="tile rq27teaser rq27teaser-wait" role="status" aria-label={t('app.loading')}><i/><span className="rq27teasertext"><b/><small/></span><i/></div> : failed ? <button className="tile rq27teaser" onClick={() => void reload()}><span>{t('queue.title')}</span><span>{t('crash.retry')}</span></button> : null}
    {open && <RateQueueModal onClose={() => setOpen(false)} />}
  </>;
}
