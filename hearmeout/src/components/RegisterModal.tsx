'use client';
import { Choices, emptyChoices } from './TrustCenter';
import { chooseArt } from '@/lib/artStorage';
import { CloseIcon } from './ui/Icons';
import { approved, confirmed } from '@/lib/legalPolicy';
import { closedBetaEnabled } from '@/lib/betaPolicy';
import { isStrongEnoughPassword } from '@/lib/authValidation';
import landingStyles from './landing17.module.css';
import Link from 'next/link';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { useMotionDismiss } from '@/lib/useMotionDismiss';
import type { TranslationKey } from '@/lib/i18n';
import { DEMO_PROFILES } from '@/lib/demoAccounts';
import { PENDING_INVITE_KEY, PENDING_INVITE_NAME_KEY } from '@/lib/pendingInvite';

const ERROR_KEY: Record<string, TranslationKey> = {
  weak_password: 'register.weakPassword',
  name_required: 'register.nameRequired',
  invalid_credentials: 'login.invalidCredentials',
  account_not_linked: 'login.accountNotLinked',
  server_config: 'auth.serverConfig',
  name_length: 'register.nameLength',
  too_many_attempts: 'auth.tooManyAttempts',
};

// Landing (signed out, spec "Landing", 13.1) — pixel-exact copy of the
// prototype's vLanding(): hero pill/title/body, the hero's own
// Create-an-account/Sign-in buttons (not the modal — the modal only
// appears once one of these is pressed, same as the prototype's
// openAuth()), the four feature tiles with their real tile styles
// (t-pop/t-soft2/plain/t-ac), and the three "see an example" links below.
// The example invite/profile links point at a real seeded demo account
// (demoAccounts.ts) instead of the prototype's fake example data.
function LandingBackground({ onAuth }: { onAuth: (mode: 'register' | 'login', trigger: HTMLButtonElement) => void }) {
  const { t } = useApp();
  const FEATURES: { title: string; bodyKey: TranslationKey }[] = [
    { title: 'Rate', bodyKey: 'landing.featureRateBody' },
    { title: 'Compare', bodyKey: 'landing.featureCompareBody' },
    { title: 'Track', bodyKey: 'landing.featureTrackBody' },
    { title: 'Belong', bodyKey: 'landing.featureBelongBody' },
  ];
  const demo = DEMO_PROFILES[0];
  const canRegister = approved();
  return (
    <div className={`wrap welcome90 ${landingStyles.landing}`}>
      <header className="hero">
        <span className="logo"><span className="mk" aria-hidden="true" />hearmeout</span>
        <h1>{t('landing.heroTitle')}</h1>
        <p className="muted">{t('landing.heroBody')}</p>
        <div className="acts">
          {canRegister ? <><button className="btn lg" onClick={e => onAuth('register', e.currentTarget)}>{t('landing.createAccount')}</button>
          <button className="btn ghost lg" onClick={e => onAuth('login', e.currentTarget)}>{t('landing.signIn')}</button></> : <>
            <button className="btn lg" onClick={e => onAuth('login', e.currentTarget)}>{t('landing.signIn')}</button>
            <a className="btn ghost lg" href="/about">{t('landing.about')}</a>
          </>}
        </div>
        {!canRegister && <p className={landingStyles.status} role="status">{closedBetaEnabled?'closed beta · existing accounts only':t('landing.paused')}</p>}
      </header>
      <dl>
        {FEATURES.map(f => (
          <div key={f.title}>
            <dt>{f.title.toLowerCase()}</dt>
            <dd>{t(f.bodyKey)}</dd>
          </div>
        ))}
      </dl>
      <div className="resources90">
        {canRegister && <><a href={`/invite/${demo.id}`}>{t('landing.seeInviteExample')}</a>
        <a href={`/u/${demo.handle}`}>{t('landing.seePublicExample')}</a><a href="/about">{t('landing.about')}</a></>}
        <a href="/privacy">{t('landing.whatWeStore')}</a>
      </div>
    </div>
  );
}

// Read once at module load, before hydration: AppContext seeds the first
// history entry on mount and rewrites "/" without its query string, so by
// the time this component's effects run the ?auth= param is already gone.
const INITIAL_AUTH = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('auth') : null;

export function RegisterModal() {
  const { t, registerWithPassword, loginWithPassword } = useApp();
  const [authOpen, setAuthOpen] = useState<'register' | 'login' | null>(()=>INITIAL_AUTH === 'register' || INITIAL_AUTH === 'login' ? INITIAL_AUTH : null);
  const mode = authOpen ?? 'register';
  const [remember,setRemember]=useState(false);
  const [choices,setChoices]=useState(emptyChoices);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  // Errors sit under their own field (prototype authHtml(): #e1 / #e2).
  const [error1, setError1] = useState('');
  const [error2, setError2] = useState('');
  const [confirmationError, setConfirmationError] = useState('');
  const clearErrors = () => { setError1(''); setError2(''); setConfirmationError(''); };
  const [submitting, setSubmitting] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const paused = mode === 'register' && !approved();
  const authDialog = useRef<HTMLFormElement>(null);
  const closeDialog = useCallback(() => {
    if (submitting) return;
    setAuthOpen(null);
    setPassword('');
    setChoices(emptyChoices);
    setRemember(false);
  }, [submitting]);
  const dismiss = useMotionDismiss(authDialog,closeDialog);
  const closeAnimated = useCallback(() => { if (!submitting) dismiss(); }, [submitting,dismiss]);

  // Restore focus in the same commit that removes inert, before the next paint.
  useLayoutEffect(() => {
    if (!authOpen && trigger.current) {
      trigger.current.focus({ preventScroll: true });
      trigger.current = null;
    }
  }, [authOpen]);

  const [pendingInviteName] = useState<string | null>(() => {
    try { return localStorage.getItem(PENDING_INVITE_KEY) ? localStorage.getItem(PENDING_INVITE_NAME_KEY) : null; }
    catch { return null; }
  });

  useEffect(()=>{
    if(!authOpen) return;
    const dialog=document.querySelector<HTMLFormElement>('form[role="dialog"]');
    // On mobile the keyboard can shrink the visual viewport without resizing 100dvh.
    const viewport = window.visualViewport;
    const overlay = dialog?.parentElement;
    function fitDialog() {
      if (!viewport || !overlay) return;
      const zoomed = viewport.scale > 1;
      overlay.style.height = zoomed ? '' : viewport.height + 'px';
      overlay.style.top = zoomed ? '' : viewport.offsetTop + 'px';
    }
    fitDialog();
    viewport?.addEventListener('resize', fitDialog);
    viewport?.addEventListener('scroll', fitDialog);
    (dialog?.querySelector<HTMLElement>('input:not(:disabled)') ?? dialog?.querySelector<HTMLElement>('button:not(:disabled),a[href]'))?.focus({preventScroll:true});
    return () => {
      viewport?.removeEventListener('resize', fitDialog);
      viewport?.removeEventListener('scroll', fitDialog);
    };
  },[authOpen]);

  useEffect(() => {
    if (!authOpen) return;
    const dialog = document.querySelector<HTMLFormElement>('form[role="dialog"]');
    function key(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();closeAnimated();return}
      if(e.key!=='Tab'||!dialog) return;
      const items=dialog.querySelectorAll<HTMLElement>('input,button:not(:disabled),a[href]');
      const first=items[0],last=items[items.length-1];
      if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus()}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus()}
    }
    document.addEventListener('keydown',key);
    return () => document.removeEventListener('keydown', key);
  },[authOpen, closeAnimated]);

  function mapError(err: unknown, fallback: TranslationKey): string {
    const code = err instanceof Error ? err.message : '';
    if (ERROR_KEY[code]) return t(ERROR_KEY[code]);
    return t(fallback);
  }

  // Same checks and messages as the prototype's doAuth(): name 2–24,
  // password 15+, handle 3–20 of a-z 0-9 _. A wrong handle or password is
  // reported under the password field without saying which one was wrong.
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (paused || submitting) return;
    clearErrors();
    let ok = true;
    if (mode === 'register') {
      const n = name.trim();
      if (n.length < 2 || n.length > 24) { setError1(t('register.nameLength')); ok = false; }
      if (!isStrongEnoughPassword(password)) { setError2(t('register.weakPassword')); ok = false; }
    } else {
      const h = handle.trim().replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(h)) { setError1(t('login.handleFormat')); ok = false; }
      if (!password) { setError2(t('register.passwordRequired')); ok = false; }
    }
    if (!ok) return;
    if (mode === 'register' && !confirmed(choices)) {
      setConfirmationError('Review each required item to continue.');
      e.currentTarget.querySelector<HTMLInputElement>('.check80 input:not(:checked)')?.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithPassword(name.trim(), password, choices);
        await chooseArt(remember?'accept':'decline');
      } else {
        await loginWithPassword(handle.trim(), password);
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      const message = code==='registration_paused'?'Registration is paused pending approval.':mapError(err, mode === 'register' ? 'register.failed' : 'login.failed');
      if (code === 'registration_paused') setConfirmationError(message);
      else if (code === 'name_required') setError1(message);
      else setError2(message);
      setSubmitting(false);
    }
  }

  return (
    <div className="rd functional81 auth81">
      <div inert={!!authOpen}><LandingBackground onAuth={(m, button) => { trigger.current = button; setAuthOpen(m); clearErrors(); }} /></div>
      {authOpen && (
        <div className="modalbg">
          <form ref={authDialog} onSubmit={handleSubmit} className="modal tile t-paper" role="dialog" aria-modal="true" aria-labelledby="mt" noValidate>
            <div className="auth15heading">
              <h2 id="mt">{paused ? t('register.pausedTitle') : mode === 'register' ? t('register.titleSignup') : t('login.title')}</h2>
              <button type="button" aria-label="close" disabled={submitting} onClick={closeAnimated}><CloseIcon /></button>
            </div>
            {paused ? <section className={landingStyles.pausedPanel}>
              <p>{t('register.pausedBody')}</p>
              <button type="button" className="btn lg" onClick={() => { setPassword(''); setChoices(emptyChoices); setRemember(false); setAuthOpen('login'); clearErrors(); }}>{t('landing.signIn')}</button>
              <Link href="/legal" prefetch={false}>all legal documents</Link><a href="/about">{t('landing.about')}</a>
            </section> : <>
            <p className="muted" style={{ fontWeight: 500, marginBottom: 12 }}>{mode === 'register' ? t('register.subtitleSignup') : t('login.subtitle')}</p>
            {mode === 'register' ? (
              <>
                <label htmlFor="au1">{t('register.nameLabel')}</label>
                <input id="au1" className="field" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('register.namePlaceholder')} autoComplete="name" autoFocus aria-invalid={!!error1} aria-describedby="e1" />
              </>
            ) : (
              <>
                <label htmlFor="au1">{t('login.handleLabel')}</label>
                <input id="au1" className="field" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder={t('login.handlePlaceholder')} autoComplete="username" autoFocus aria-invalid={!!error1} aria-describedby="e1" />
              </>
            )}
            <p className="ferr" id="e1" role="alert">{error1}</p>
            <label htmlFor="au2" style={{ marginTop: 10 }}>{t('register.passwordLabel')}</label>
            <input id="au2" type="password" className="field" aria-invalid={!!error2} aria-describedby="e2" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'register' ? t('register.passwordPlaceholder') : t('login.passwordPlaceholder')} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />

            <p className="ferr" id="e2" role="alert">{error2}</p>
            {mode === 'register' && <>
              <Choices value={choices} error={confirmationError} change={next => {
                setChoices(next);
                if (confirmed(next)) setConfirmationError('');
              }} />
              <label className="optional80">
                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
                <span>Optional. Cache album details, artist photos and colours on this device until sign-out or withdrawal.</span>
              </label>
            </>}
            <nav aria-label="legal"><a href="/legal/cookies" target="_blank" rel="noreferrer">cookie policy</a><a href="/legal" target="_blank" rel="noreferrer">all legal documents</a></nav>
            {pendingInviteName && <p className="tag" style={{ marginTop: 10 }}>{t('register.pendingInviteNote', { name: pendingInviteName })}</p>}

            <div className="acts">
              <button className="btn lg" disabled={submitting || paused}>
                {submitting
                  ? (mode === 'register' ? t('register.submitting') : t('login.submitting'))
                  : (mode === 'register' ? t('register.submit') : t('login.submit'))}
              </button>
            </div>

            {mode === 'register' || approved() ? <button type="button" className="link" style={{ marginTop: 6 }} disabled={submitting} onClick={() => { setPassword(''); setChoices(emptyChoices); setRemember(false); setAuthOpen((m) => (m === 'register' ? 'login' : 'register')); clearErrors(); }}>
              {mode === 'register' ? t('register.switchToLogin') : t('login.switchToRegister')}
            </button> : <p className={landingStyles.status}>{closedBetaEnabled?'closed beta · existing accounts only':t('landing.paused')}</p>}
            </>}
          </form>
        </div>
      )}
    </div>
  );
}
