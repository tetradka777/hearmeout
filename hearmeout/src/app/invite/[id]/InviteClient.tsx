'use client';

/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-location-assign-relative-destination --
   This page lives outside AppProvider; links into the app ("/", "/?auth=…")
   must be full page loads so the app shell boots fresh (RegisterModal reads
   ?auth= at module load, before the first history entry rewrites "/"). */
import { useEffect, useState } from 'react';
import { userAvatarStyle } from '@/lib/format';
import { translate, type Language, type TranslationKey } from '@/lib/i18n';
import { useLoadedLanguage } from '@/lib/useLoadedLanguage';
import { loadInviteViewer, sendInviteRequest, type InviterInfo, type InviteRelation } from '@/lib/inviteState';
import { PENDING_INVITE_KEY, PENDING_INVITE_NAME_KEY } from '@/lib/pendingInvite';

export type { InviterInfo } from '@/lib/inviteState';

// Plain client page, deliberately outside AppProvider/AppGate (same as
// /u/[handle]) — this is a link handed to someone who may not have an
// account or an active session yet, so it can't depend on app state.
// vInvite() in reference/app.js: one centred ink card. Adding sends a
// normal friend request that stays pending until the inviter accepts
// (spec 13.x), not an instant friendship.
// The server page (page.tsx) resolves the inviter and the visitor's language
// up front, so the card and the <title> are there in the first HTML.
// `host` comes from the server request, so the first HTML and the browser
// render the same text (window.location here broke hydration).
export default function InviteClient({ id, initialInviter, initialLanguage, host }: { id: string; initialInviter: InviterInfo | null; initialLanguage: Language; host: string }) {
  const [inviter, setInviter] = useState<InviterInfo | null>(initialInviter);
  // `id` from the URL may be an invite code; API calls need the account id.
  const userId = initialInviter?.id ?? id;
  const [notFound, setNotFound] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [relation, setRelation] = useState<InviteRelation>('none');
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const textLanguage = useLoadedLanguage(language);
  const t = (key: TranslationKey, vars?: Record<string, string | number>) => translate(textLanguage, key, vars);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    loadInviteViewer(fetch, userId, controller.signal).then(result => {
      if (cancelled) return;
      if (result.state === 'missing') { setNotFound(true); return; }
      if (result.state === 'anonymous') { setAuthed(false); return; }
      setAuthed(true);
      setInviter(result.profile);
      setLanguage(result.language);
      setRelation(result.relation);
    }).catch(() => { if (!cancelled) setLoadError(true); }).finally(() => clearTimeout(timeout));
    return () => { cancelled = true; clearTimeout(timeout); controller.abort(); };
  }, [userId, attempt]);

  const add = async () => {
    setStatus('sending');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const result = await sendInviteRequest(fetch, userId, controller.signal);
    clearTimeout(timeout);
    if (result === 'error') { setStatus('error'); return; }
    setRelation(result);
    setStatus('idle');
  };

  const retryLoad = () => { setLoadError(false); setAttempt(n => n + 1); };

  const goAuth = (mode: 'register' | 'login') => {
    if (!inviter) return;
    try {
      localStorage.setItem(PENDING_INVITE_KEY, userId);
      localStorage.setItem(PENDING_INVITE_NAME_KEY, inviter.name.split(' ')[0]);
    } catch { /* storage unavailable: the visitor can still add them later */ }
    window.location.href = `/?auth=${mode}`;
  };


  let body;
  if (notFound) {
    body = <h1 className="big">{t('invite.invalid')}</h1>;
  } else if (!inviter) {
    body = <p className="muted" role="status" style={{ fontWeight: 600 }}>{t('invite.loading')}</p>;
  } else {
    const first = inviter.name.split(' ')[0];
    let cta;
    if (loadError) cta = <><p className="ferr" role="alert">{t('invite.error')}</p><button className="btn lg" onClick={retryLoad}>{t('crash.retry')}</button></>;
    else if (authed === null) cta = <p className="muted" role="status">{t('invite.loading')}</p>;
    else if (relation === 'self') cta = <p className="muted" style={{ fontWeight: 600 }}>{t('invite.self')}</p>;
    else if (authed === false) cta = (
      <>
        <button className="btn lg" onClick={() => goAuth('register')}>{t('pub.signUpToAdd', { name: first })}</button>
        <button className="btn ghost lg" onClick={() => goAuth('login')}>{t('invite.haveAccount')}</button>
      </>
    );
    else if (relation === 'demo') cta = <p className="muted" style={{ fontWeight: 600 }}>{t('invite.demo')}</p>;
    else if (relation === 'friend') cta = <span className="tag">{t('invite.alreadyFriends')}</span>;
    else if (relation === 'out') cta = <span className="tag">{t('invite.requestSent')}</span>;
    else if (authed) cta = (
      <button className="btn lg" disabled={status === 'sending'} onClick={add}>
        {status === 'sending' ? t('invite.adding') : t('invite.add', { name: first })}
      </button>
    );

    body = (
      <>
        <span aria-hidden="true" className="avt lgA" style={userAvatarStyle(inviter)}>{!inviter.avatarUrl && inviter.name[0].toUpperCase()}</span>
        <p className="eyebrow muted" style={{ margin: 0, overflowWrap: 'anywhere', whiteSpace: 'normal', overflowX: 'visible' }}>{host}/invite/{encodeURIComponent(id)}</p>
        <h1 className="big" title={inviter.name} style={{ margin: 0, fontSize: 'clamp(30px,6vw,48px)' }}>{t('invite.title', { name: inviter.name })}</h1>
        <p className="muted" style={{ fontWeight: 600, maxWidth: '40ch' }}>{t('invite.body', { name: first })}</p>
        <div className="acts" style={{ justifyContent: 'center' }}>{cta}</div>
        {status === 'error' && <p className="ferr" role="alert">{t('invite.error')}</p>}
        {authed === false && relation !== 'self' && <small className="muted" style={{ fontWeight: 700 }}>{t('invite.autoNote')}</small>}
      </>
    );
  }

  return (
    <main className="rd" lang={textLanguage}>
      <div className="wrap invite91">
        <div className="tile t-ink glow" style={{ maxWidth: 640, margin: '20px auto', textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 10 }}>
          {body}
        </div>
        <div style={{ textAlign: 'center' }}><a href="/" className="link">{t('invite.openApp')}</a></div>
      </div>
    </main>
  );
}
