import Link from 'next/link';

type Reason = 'offline' | 'waiting' | 'error' | 'missing';
const copy: Record<Reason, {title: string; description: string}> = {
  offline: {title: "You're offline.", description:'Reconnect to keep listening.'},
  waiting: {title:'One moment.', description:'This is taking longer than usual.'},
  error: {title:"Couldn't open HearMeOut.", description:'Try again in a moment.'},
  missing: {title:'Nothing here.', description:'This page may have moved.'},
};
export function RecoveryScreen({reason, retry, home = false, action = 'try again'}: {reason: Reason; retry?: () => void; home?: boolean; action?: string}) {
  const c = copy[reason];
  return <main className="rd recovery14 recovery15" data-recovery={reason}>
    <div className="recovery14-inner">
      <span aria-hidden="true" className="recovery14-mark"/>
      <div key={reason} role="status">
        <h1>{c.title}</h1>
        <p className="recovery14-description">{c.description}</p>
      </div>
      <div className="recovery14-actions">
        {retry && <button className="recovery14-primary" onClick={retry}>{action}</button>}
        {home && <Link className={retry ? 'recovery14-secondary' : 'recovery14-primary'} href="/">back to home</Link>}
      </div>
    </div>
  </main>;
}
