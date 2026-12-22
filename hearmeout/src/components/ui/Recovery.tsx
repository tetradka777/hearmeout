import Link from 'next/link';
type Reason = 'offline' | 'waiting' | 'error' | 'missing';
const copy: Record<Reason, {label: string; title: string; description: string; hint: string}> = {
  offline: {label:'no connection', title:'You’re offline.', description:'HearMeOut couldn’t reach the network. Check your connection, then try again.', hint:'Your saved ratings are not changed by a lost connection.'},
  waiting: {label:'connecting', title:'Taking a little longer.', description:'The connection is slow. You can wait, or try connecting again.', hint:'We won’t make you wait for every image and secondary section.'},
  error: {label:'connection interrupted', title:'Couldn’t load HearMeOut.', description:'The page didn’t finish loading. Try again, or head home if the problem persists.', hint:'Unsaved changes may need to be made again.'},
  missing: {label:'404 · page unavailable', title:'Wrong record.', description:'This page isn’t here. The link may be incorrect or the page may have moved.', hint:'There’s plenty more music to find.'},
};
export function RecoveryScreen({reason, retry, home = false, action = 'try again'}: {reason: Reason; retry?: () => void; home?: boolean; action?: string}) {
  const c = copy[reason];
  return <main className="rd recovery14" data-recovery={reason}>
    <div className="recovery14-inner">
      <div className="recovery14-brand" aria-label="HearMeOut"><span aria-hidden="true" className="recovery14-mark"/> <span>hearmeout</span></div>
      <div className="recovery14-status" role="status"><i aria-hidden="true"/>{c.label}</div>
      <h1>{c.title}</h1>
      <p className="recovery14-description">{reason === "error" && !home ? "The page couldn’t finish loading. Try reconnecting, or reopen HearMeOut later." : c.description}</p>
      <div className="recovery14-actions">
        {retry && <button className="recovery14-primary" onClick={retry}>{action}<span aria-hidden="true">↗</span></button>}
        {home && <Link className={retry ? 'recovery14-secondary' : 'recovery14-primary'} href="/">back to home <span aria-hidden="true">→</span></Link>}
      </div>
      <p className="recovery14-hint">{c.hint}</p>
    </div>
    <footer className="recovery14-footer">hearmeout <span>·</span> music, together.</footer>
  </main>;
}