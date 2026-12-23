'use client';
import { Initial } from './ui/Initial';

import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSheet } from '@/lib/useSheet';
import { usePanelFocus } from '@/lib/usePanelFocus';
import { useApp } from '@/lib/AppContext';
import { userAvatarStyle } from '@/lib/format';
import { CloseIcon, CompassSearchIcon } from './ui/Icons';
import { CoverArt } from './ui/CoverArt';
import { ownerVersion } from '@/lib/cachedJson';
import { readShareReceipt, selectShareTargets, SHARE_TARGET_LIMIT } from '@/lib/albumShare';

// "Share album": pick friends (and add a note) to send it to — each gets a
// notification and a push — or copy / share the album's link.
export function ShareAlbumModal({ album, onClose }: {
  album: { id: string; title: string; artist: string; cover: string | null };
  onClose: () => void;
}) {
  const { t, me, showToast } = useApp();
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [error, setError] = useState<'share.failed' | 'share.tooMany' | null>(null);
  const friends = me?.friends ?? [];
  const query = filter.trim().toLocaleLowerCase().replace(/^@/, '');
  const shownFriends = query ? friends.filter(f => f.name.toLocaleLowerCase().includes(query) || f.handle.toLocaleLowerCase().includes(query)) : friends;
  const url = `${typeof window !== 'undefined' ? window.location.origin : 'https://hearmeoutt.art'}/?screen=rate&id=${encodeURIComponent(album.id)}`;

  const { dismiss: animateDismiss, handle } = useSheet(onClose);
  const dismiss = () => { if (!sending.current) animateDismiss(); };
  const panel = usePanelFocus(dismiss);

  const toggle = (id: string) => {
    if (sending.current) return;
    setError(null);
    setPicked(p => selectShareTargets(p, id));
  };

  const send = async () => {
    if (!picked.length || sending.current) return;
    const generation = ownerVersion();
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ kind: 'album', to: picked, albumId: album.id, title: album.title, artist: album.artist, cover: album.cover, note }),
      }).catch(() => null);
      if (generation !== ownerVersion() || !mounted.current) return;
      if (res?.status === 429) { setError('share.tooMany'); return; }
      if (!res?.ok) { setError('share.failed'); return; }
      const result = readShareReceipt(await res.json().catch(() => null), picked.length);
      if (generation !== ownerVersion() || !mounted.current) return;
      if (result === null) { setError('share.failed'); return; }
      showToast(result === 'already' ? t('share.already') : t('share.sent', { n: result }));
      onClose();
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  // The phone's own share sheet when there is one, else the clipboard.
  const shareLink = async () => {
    const text = t('share.linkText', { title: album.title, artist: album.artist });
    try {
      if (navigator.share) { await navigator.share({ title: album.title, text, url }); return; }
      await navigator.clipboard.writeText(url);
      showToast(t('share.copied'));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) showToast(t('share.failed'));
    }
  };

  if (typeof document === 'undefined' || !document.querySelector('.rd')) return null;
  return createPortal(
    <div className="modalbg" onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className="modal tile sha19" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="shat">
        <div className="hd" {...(busy ? { ref: handle.ref } : handle)}>
          <CoverArt url={album.cover ?? undefined} fallbackLetter={album.artist[0] || '?'} className="cov" px={120} style={{ width: 56, height: 56, flex: 'none' }} />
          <div className="g">
            <h2 id="shat">{t('share.title')}</h2>
            <small className="muted">{album.title} · {album.artist}</small>
          </div>
          <button className="ib" onClick={dismiss} disabled={busy} aria-label={t('recap.close')}><CloseIcon /></button>
        </div>
        {friends.length ? (
          <>
            <p className="k">{t('share.toFriends')}{friends.length > SHARE_TARGET_LIMIT && <small className="share16-count"> {picked.length}/{SHARE_TARGET_LIMIT}</small>}</p>
            {friends.length > 8 && <label className="share16-search"><CompassSearchIcon /><input type="search" value={filter} placeholder={t('share.findFriends')} aria-label={t('share.findFriends')} onChange={e => setFilter(e.target.value)} disabled={busy} /></label>}
            <div className="frs" data-empty={!shownFriends.length || undefined}>
              {shownFriends.map((f) => {
                const on = picked.includes(f.id);
                return (
                  <button key={f.id} className={on ? 'on' : ''} aria-pressed={on} disabled={busy || (!on && picked.length >= SHARE_TARGET_LIMIT)} onClick={() => toggle(f.id)}>
                    <span className="share16-avatar"><span className="dot" style={{ ...userAvatarStyle(f), backgroundSize: 'cover' }}>{!f.avatarUrl && <Initial name={f.name} />}</span>{on && <span className="share16-tick"><i className="ic ic-check" aria-hidden="true" /></span>}</span>
                    <small title={f.name}>{f.name}</small>
                  </button>
                );
              })}
              {!shownFriends.length && <p className="share16-empty" role="status">{t('share.noMatches')}</p>}
            </div>
            <input className="field" aria-label={t('share.notePlaceholder')} maxLength={200} disabled={busy} placeholder={t('share.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
            {error && <p className="share16-error" role="alert">{t(error)}</p>}
            <button className="btn" disabled={!picked.length || busy} aria-busy={busy} onClick={send}>
              {busy ? t('invite.adding') : picked.length ? t('share.sendTo', { n: picked.length }) : t('share.pickFriends')}
            </button>
          </>
        ) : <p className="muted" style={{ fontWeight: 600 }}>{t('share.noFriends')}</p>}
        <button className="btn ghost" disabled={busy} onClick={shareLink}>{t('share.link')}</button>
      </div>
    </div>,
    document.querySelector('.rd')!,
  );
}
