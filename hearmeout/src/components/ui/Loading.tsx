import type { ScreenName } from '@/lib/types';
import { useApp } from '@/lib/AppContext';

type Shape = 'album' | 'artist' | 'track' | 'profile' | 'activity' | 'weekly' | 'diary'
  | 'history' | 'discover' | 'search' | 'review' | 'concert' | 'groups' | 'notifications' | 'stats' | 'detail';

const screens: Partial<Record<ScreenName, Shape>> = {
  catalog: 'weekly', rate: 'detail', artist: 'profile', profile: 'profile', friend: 'profile',
  discover: 'discover', history: 'history', diary: 'diary', recap: 'weekly', stats: 'stats',
  groups: 'groups', group: 'groups', concerts: 'concert', notifications: 'notifications', later: 'track',
};

export function ScreenLoading({ screen }: { screen: ScreenName }) {
  return <Loading shape={screens[screen] ?? 'track'} />;
}

// One announcement per region. Never put placeholder controls in the tab order.
export function Loading({ shape }: { shape: Shape }) {
  const { t } = useApp();
  const count = ['weekly', 'detail', 'profile', 'review'].includes(shape) ? 1
    : shape === 'groups' || shape === 'activity' ? 2 : shape === 'history' ? 6 : 3;
  return <div className="sk13" data-shape={shape} role="status">
    <span className="sr">{t('app.loading')}</span>
    <div className="sk13grid" aria-hidden="true" aria-busy="true">
      {Array.from({ length: count }, (_, i) => <div key={i} className="sk13item">
        <i /><div><b /><b /></div>
      </div>)}
    </div>
  </div>;
}
