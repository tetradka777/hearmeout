import type { ScreenName } from '@/lib/types';
import { useApp } from '@/lib/AppContext';

type Shape = 'album' | 'artist' | 'track' | 'profile' | 'activity' | 'weekly' | 'diary'
  | 'history' | 'discover' | 'search' | 'review' | 'concert' | 'groups' | 'notifications' | 'stats' | 'detail' | 'recap';

const screens: Partial<Record<ScreenName, Shape>> = {
  catalog: 'weekly', rate: 'detail', artist: 'profile', profile: 'profile', friend: 'profile',
  discover: 'discover', history: 'history', diary: 'diary', recap: 'recap', stats: 'stats',
  groups: 'groups', group: 'groups', concerts: 'concert', notifications: 'notifications', later: 'track',
};

export function ScreenLoading({ screen }: { screen: ScreenName }) {
  return <Loading shape={screens[screen] ?? 'track'} />;
}
const Lines = () => <span className="sk27lines"><i/><i/></span>;

function CardWait({activity}:{activity:boolean}) {
  return <article className={activity ? 'dkc13 rvc15 fdc15 feed61card artwork71 has-asd sk27card' : 'dkc13 rvc15 reviewCover15 sk27card'}>
    <div className="hd"><span className="who13"><span className="avs"><span className="dot sk27fill"/></span><span className="g"><Lines/></span></span>{!activity && <span className="sk27score sk27fill"/>}</div>
    <div className="bd">{activity ? <Lines/> : <><div className="alb13"><span className="sk27cover sk27fill"/><Lines/></div><Lines/></>}</div>
    {activity && <div className="asd"><div className="sk27square sk27fill"/></div>}
    <div className="ft"><span className="sk27foot sk27fill"/><span className="sk27foot sk27fill"/></div>
  </article>;
}
function RecapWait() {
  return <section className="rsh13 sk27recap">
    <header className="rh"><span className="avt sk27fill"/><div className="g"><Lines/></div><span className="sk27play sk27fill"/></header>
    <div className="vb"><span className="sk27pill sk27fill"/><Lines/></div>
    <div className="st">{[0,1,2].map(n=><div key={n}><Lines/></div>)}</div>
    <div className="sc"><span className="sk27pill sk27fill"/>{[0,1,2].map(n=><div key={n} className="ln"><span className="sk27rank sk27fill"/><span className="sk27cover sk27fill"/><Lines/><span className="sk27rank sk27fill"/></div>)}</div>
  </section>;
}
function DetailWait() {
  return <div className="sk27detail"><span className="sk27detail-cover sk27fill"/><Lines/><span className="sk27detail-actions sk27fill"/><div className="sk27detail-section"><Lines/>{[0,1,2].map(n=><div className="sk27row" key={n}><span className="sk27cover sk27fill"/><Lines/></div>)}</div></div>;
}
function ProfileWait() {
  return <div className="sk27profile"><div className="sk27profile-head"><span className="sk27avatar sk27fill"/><Lines/></div><div className="sk27profile-stats sk27fill"/><div className="sk27grid">{[0,1,2].map(n=><span className="sk27square sk27fill" key={n}/>)}</div></div>;
}

// Use the final layout containers so breakpoints and gutters stay in sync.
export function CardWait35({ kind }: { kind: 'albums' | 'groups' | 'clubs' }) {
  const { t } = useApp();
  const layout = kind === 'albums' ? 'hrow sr14' : kind === 'groups' ? 'list68' : 'fg14';
  return <div className={layout + ' wait35'} role="status" data-motion-loading="">
    <span className="sr">{t('app.loading')}</span>
    {Array.from({ length: kind === 'albums' ? 6 : 2 }, (_, index) => <i key={index} aria-hidden="true" />)}
  </div>;
}

export function Loading({ shape }: { shape: Shape }) {
  const { t } = useApp();
  if (shape === 'activity' || shape === 'review' || shape === 'recap' || shape === 'detail' || shape === 'profile') {
    return <div className="sk27" data-shape={shape} role="status"><span className="sr">{t('app.loading')}</span><div aria-hidden="true" className={shape === 'review' ? 'home51reviews sk27cards' : 'sk27cards'}>
      {shape === 'activity' ? [0,1].map(n=><CardWait activity key={n}/>) : shape === 'review' ? [0,1].map(n=><CardWait activity={false} key={n}/>) : shape==='recap' ? <RecapWait/> : shape==='detail' ? <DetailWait/> : <ProfileWait/>}
    </div></div>;
  }
  const count = ['weekly'].includes(shape) ? 1 : shape === 'groups' ? 2 : shape === 'history' ? 6 : 3;
  return <div className="sk13" data-shape={shape} role="status">
    <span className="sr">{t('app.loading')}</span>
    <div className="sk13grid" aria-hidden="true" aria-busy="true">
      {Array.from({ length: count }, (_, i) => <div key={i} className="sk13item"><i /><div><b /><b /></div></div>)}
    </div>
  </div>;
}
