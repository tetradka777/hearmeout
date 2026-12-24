// Deliberately independent of the app shell, context, router and i18n loader:
// the same view can render on a missing route and in the root error boundary.
export type RecoveryReason = 'offline' | 'waiting' | 'error' | 'missing';

export const RECOVERY_COPY = {
  offline: {
    badge: 'No connection', art: 'SIGNAL LOST', code: 'OFFLINE',
    title: "You're offline.",
    description: 'HearMeOut couldn’t reach the network. Check your connection, then try again.',
  },
  waiting: {
    badge: 'Still loading', art: 'ON STANDBY', code: 'WAITING',
    title: 'Taking a little longer.',
    description: 'We’re still opening the page. You can wait here or try to load it again.',
  },
  error: {
    badge: 'Page unavailable', art: 'SKIPPED BEAT', code: 'RETRY',
    title: 'A skipped beat.',
    description: 'Something interrupted this page. Try loading it again in a moment.',
  },
  missing: {
    badge: 'Page not found', art: 'OFF THE TRACK', code: '404',
    title: 'Lost in the grooves.',
    description: 'This page may have moved or the link may be incorrect. Let’s get you back to HearMeOut.',
  },
} as const satisfies Record<RecoveryReason, {
  badge: string; art: string; code: string; title: string; description: string;
}>;

function RetryIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 11a8 8 0 1 0-2.1 6.4M20 5v6h-6"/>
  </svg>;
}
function HomeIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.5 10.5 12 4l7.5 6.5V20H14v-5H10v5H4.5z"/>
  </svg>;
}

export function RecoveryFrame({
  reason, retry, home = false, action = 'try again', homeLabel = 'back to home',
}: {
  reason: RecoveryReason;
  retry?: () => void;
  home?: boolean;
  action?: string;
  homeLabel?: string;
}) {
  const c = RECOVERY_COPY[reason];
  return <main className="recovery25" data-recovery={reason}>
    <div className="recovery25-wrap inner">
      <header className="recovery25-head">
        <div className="recovery25-brand"><span className="recovery25-brand-mark" aria-hidden="true"/>hearmeout</div>
        <span className="recovery25-interlude" aria-hidden="true">interlude / side b</span>
      </header>
      <div className="recovery25-layout">
        <div key={reason} className="recovery25-art" data-record-state={reason} aria-hidden="true">
          <div className="recovery25-art-top"><span>HEARMEOUT&nbsp; / &nbsp;SIDE B</span><span className="recovery25-signal"><i/><i/><i/><i/></span></div>
          <div className="recovery25-turntable">
            <div className="recovery25-record"><div className="recovery25-label"><span className="recovery25-label-mark"/></div></div>
            <span className="recovery25-tonearm"/>
          </div>
          <div className="recovery25-art-bottom"><strong className="recovery25-art-title">{c.art}</strong><span className="recovery25-art-code">{c.code}</span></div>
        </div>
        <section className="recovery25-copy" aria-label="Page status">
          <div key={reason} role="status" aria-atomic="true" className="recovery25-message">
            <div className="recovery25-badge"><span aria-hidden="true"/>{c.badge}</div>
            <h1>{c.title}</h1>
            <p className="recovery25-description">{c.description}</p>
          </div>
          {(retry || home) && <div className="recovery25-actions">
            {retry && <button type="button" className="recovery25-primary" onClick={retry}><span>{action}</span><RetryIcon/></button>}
            {/* A full navigation is intentional: it also works if Next's router failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            {home && <a className={retry ? 'recovery25-secondary' : 'recovery25-primary'} href="/"><span>{homeLabel}</span><HomeIcon/></a>}
          </div>}
        </section>
      </div>
    </div>
  </main>;
}
