'use client';
import { Initial } from './Initial';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePanelFocus } from '@/lib/usePanelFocus';
import { useMotionDismiss } from '@/lib/useMotionDismiss';
import { useApp } from '@/lib/AppContext';
import { formatRelative, userAvatarStyle } from '@/lib/format';
import { REACTIONS, type ReactionKind } from '@/lib/reactions';
import { setCommentCount, toggleReaction, useSocial } from '@/lib/socialClient';
import type { SocialComment } from '@/app/api/social/comments/route';
import type { TranslationKey } from '@/lib/i18n';
import { CloseIcon } from './Icons';

const ICON: Record<ReactionKind, string> = { heart: 'heart', flame: 'flame', spark: 'spark', repeat: 'repeat', star: 'star' };
const LABEL: Record<ReactionKind, TranslationKey> = {
  heart: 'social.rHeart', flame: 'social.rFlame', spark: 'social.rSpark', repeat: 'social.rRepeat', star: 'social.rStar',
};

// Comments and reactions under a card (after Superfan): a speech bubble
// with the comment count, the reactions given so far, and a smiley that
// opens the five reactions. Nothing is shown where the viewer can't take
// part (or before migration 029 is applied).
export function SocialBar({ target, title }: { target: string | null; title?: string }) {
  const { t } = useApp();
  const s = useSocial(target);
  const [picker, setPicker] = useState(false);
  const [comments, setComments] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLSpanElement>(null);
  const closePicker = useMotionDismiss(popup,()=>setPicker(false));
  useEffect(() => {
    if (!picker) return;
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) closePicker(); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [picker, closePicker]);
  if (!target || s === null) return null;
  const counts = s?.reactions ?? {};
  const mine = s?.mine ?? [];
  const react = (k: ReactionKind) => { if(picker) closePicker(); toggleReaction(target, k); };
  return (
    <span className="sb14" onClick={(e) => e.stopPropagation()} ref={wrap}>
      <button className="sbb" onClick={() => setComments(true)} aria-label={t('social.comments')}>
        <i className="ic ic-chat" aria-hidden="true" />{s && s.comments > 0 && <b>{s.comments}</b>}
      </button>
      {REACTIONS.filter((k) => (counts[k] || 0) > 0).map((k) => (
        <button key={k} className={`rxc${mine.includes(k) ? ' on' : ''}`} onClick={() => react(k)} aria-pressed={mine.includes(k)} aria-label={t(LABEL[k])}>
          <i className={`ic ic-${ICON[k]}`} aria-hidden="true" /><b>{counts[k]}</b>
        </button>
      ))}
      <span className="rpk">
        <button className="sbb" onClick={() => picker ? closePicker() : setPicker(true)} aria-expanded={picker} aria-label={t('social.react')}>
          <i className="ic ic-smile" aria-hidden="true" />
        </button>
        {picker && (
          <span className="pk14" role="menu" ref={popup}>
            {REACTIONS.map((k) => (
              <button key={k} role="menuitem" className={mine.includes(k) ? 'on' : ''} onClick={() => react(k)} aria-label={t(LABEL[k])} title={t(LABEL[k])}>
                <i className={`ic ic-${ICON[k]}`} aria-hidden="true" />
              </button>
            ))}
          </span>
        )}
      </span>
      {comments && <CommentsModal key={target} target={target} title={title} onClose={() => setComments(false)} />}
    </span>
  );
}

// The comments on one thing, and a field to add yours. Portaled into .rd:
// screens animate a transform, which would trap position:fixed.
function CommentsModal({ target, title, onClose }: { target: string; title?: string; onClose: () => void }) {
  const { t, language, me, viewFriend, showToast } = useApp();
  const panelRef = useRef<HTMLDivElement>(null);
  const dismiss = useMotionDismiss(panelRef, onClose);
  const panel = usePanelFocus(dismiss, panelRef);
  const [list, setList] = useState<SocialComment[] | null>(null);
  const [issue, setIssue] = useState<'restricted' | 'failed' | 'unavailable' | null>(null);
  const [revision, setRevision] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const reload = () => {
    setIssue(null);
    setRevision(n => n + 1);
  };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      try {
        const res = await fetch(`/api/social/comments?target=${encodeURIComponent(target)}`, { signal });
        if (signal.aborted) return;
        if (res.status === 401 || res.status === 403) {
          setList(null);
          setIssue('restricted');
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json() as { comments: SocialComment[]; ready: boolean };
        if (signal.aborted) return;
        if (!data.ready) {
          setIssue('unavailable');
          return;
        }
        if (!Array.isArray(data.comments)) throw new Error();
        setList(data.comments);
        setCommentCount(target, data.comments.length);
      } catch {
        if (!signal.aborted) setIssue('failed');
      }
    }
    void read();
    return () => controller.abort();
  }, [target, revision]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const res = await fetch('/api/social/comments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, body }) }).catch(() => null);
    setSending(false);
    if (!res?.ok) { showToast(res?.status === 503 ? t('social.notReady') : res?.status === 429 ? t('social.tooMany') : t('social.failed')); return; }
    setText('');
    reload();
  };
  const remove = async (id: number) => {
    const res = await fetch(`/api/social/comments?id=${id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) reload(); else showToast(t('social.failed'));
  };

  return createPortal(
    <div className="modalbg" onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className="modal tile cm14" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="cmtitle">
        <div className="hd">
          <div><h2 id="cmtitle" style={{ margin: 0 }}>{t('social.comments')}</h2>{title && <small className="muted">{title}</small>}</div>
          <button className="ib" onClick={dismiss} aria-label={t('recap.close')}><CloseIcon /></button>
        </div>
        <div className="ls">
          {issue === 'failed' ? <div role="status"><p>{t('generic.loadError')}</p><button className="btn ghost" onClick={reload}>{t('crash.retry')}</button></div>
            : issue === 'restricted' ? <p role="status">{t('social.restricted')}</p>
            : issue === 'unavailable' ? <p role="status">{t('social.notReady')}</p>
            : list === null ? <p className="muted" role="status">{t('app.loading')}</p>
            : !list.length ? <p className="muted" style={{ fontWeight: 600 }}>{t('social.noComments')}</p>
            : list.map((c) => (
              <div className="cmt" key={c.id}>
                <button className="dot" style={{ ...userAvatarStyle(c.user), backgroundSize: 'cover' }} onClick={() => { if (c.user.id !== me?.id) { onClose(); viewFriend(c.user.id); } }} aria-label={c.user.name}>{!c.user.avatarUrl && <Initial name={c.user.name} />}</button>
                <div className="g">
                  <b>{c.user.name} <small className="muted">· {formatRelative(c.createdAt, language)}</small></b>
                  <p tabIndex={/\S{20}/u.test(c.body) ? 0 : undefined}>{c.body}</p>
                </div>
                {c.canDelete && <button className="link del" onClick={() => remove(c.id)}>{t('social.delete')}</button>}
              </div>
            ))}
        </div>
        {!issue && list !== null && (
          <div className="nw">
            <textarea className="field" aria-label={t('social.writeComment')} rows={2} maxLength={500} placeholder={t('social.writeComment')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button className="btn" onClick={send} disabled={!text.trim() || sending}>{t('social.send')}</button>
          </div>
        )}
      </div>
    </div>,
    document.querySelector('.rd') ?? document.body,
  );
}
