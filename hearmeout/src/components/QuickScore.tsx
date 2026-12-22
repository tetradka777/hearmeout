'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/lib/AppContext';
import { usePanelFocus } from '@/lib/usePanelFocus';
import { useSheet } from '@/lib/useSheet';
import type { RatingRecord, ScreenName } from '@/lib/types';
import { StarSlider } from './redesign/Stars';
import { CloseIcon } from './ui/Icons';

type Props = { rating: RatingRecord; title: string; label: string };
export function QuickScore({ rating, title, label }: Props) {
  const [open, setOpen] = useState(false);
  if (typeof rating.isPrivate !== "boolean" || !Array.isArray(rating.tags)) return <>{label}</>;
  return <>
    <button className="quick13" aria-haspopup="dialog" aria-label={`edit rating for ${title}, ${rating.stars} out of 5`}
      onClick={() => setOpen(true)}><i className="ic ic-star" aria-hidden="true" />{label}</button>
    {open && <Editor rating={rating} title={title} close={() => setOpen(false)} />}
  </>;
}

function Editor({ rating, title, close }: Omit<Props, 'label'> & { close: () => void }) {
  const { state, publishRating, me } = useApp();
  const [source] = useState<{ screen: ScreenName; owner?: string }>({ screen: state.activeScreen, owner: me?.id });
  const [draft, setDraft] = useState(rating.stars);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { dismiss, handle } = useSheet(close);
  const panel = usePanelFocus(dismiss);
  const root = document.querySelector('.rd');
  if (!root || source.screen !== state.activeScreen || source.owner !== me?.id) return null;
  const save = async () => {
    if (busy || draft === rating.stars) return;
    setBusy(true);
    setFailed(false);
    try {
      if (await publishRating(rating.albumId, draft, rating.review ?? '', rating.tags, rating.isPrivate)) close();
      else setFailed(true);
    } finally { setBusy(false); }
  };
  return createPortal(<div className="modalbg" onClick={e => { if (e.target === e.currentTarget) dismiss(); }}>
    <div ref={panel} className="modal tile rq19 editor13" tabIndex={-1} role="dialog" aria-label="edit rating" aria-modal="true">
      <div className="hd" {...handle}><h2>edit rating</h2><button className="ib" aria-label="close" onClick={dismiss}><CloseIcon /></button></div>
      <p>{title}</p>
      <fieldset disabled={busy}><StarSlider size={36} value={draft} onChange={setDraft} /></fieldset>
      <p>{draft.toFixed(1)} / 5{rating.isPrivate && ' · private'}</p>
      {failed && <p role="alert">couldn’t save your rating</p>}
      <button className="btn" aria-busy={busy} disabled={busy || draft === rating.stars} onClick={save}>{busy ? 'saving…' : failed ? 'try again' : 'save rating'}</button>
    </div>
  </div>, root);
}
