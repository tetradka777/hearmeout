'use client';
import { Loading } from '../ui/Loading';
import { Initial } from '../ui/Initial';

import { useApp } from '@/lib/AppContext';
import { usePlayer } from '@/lib/PlayerContext';
import { useCachedJson } from '@/lib/cachedJson';
import { userAvatarStyle } from '@/lib/format';
import type { FanClubMember, FanClubPage } from '@/app/api/fanclubs/[id]/route';
import { CoverWall } from '../ui/Visual';
import { qualifyingRepeats } from '@/lib/repeatSelection';
import { RankRows } from '../ui/RankRows';

const TOP = 5;

// The club tab on the artist page (fan clubs are artist follows): the artist over
// their blurred photo with the club's numbers (members, plays this month,
// new this week) and join / leave; what the club has on repeat; who listens
// most; and the members themselves (you, friends and open profiles; the
// rest as a count).
export function FanClubPanel({ id, name }: { id: string; name: string }) {
  const { t, me, viewFriend } = useApp();
  const { playQueue } = usePlayer();
  const page = useCachedJson<FanClubPage>(`/api/fanclubs/${id}?name=${encodeURIComponent(name)}`);
  const data = page.data;
  const repeated = qualifyingRepeats(data?.tracks.map(track => ({ ...track, artist: name })));

  const shown = data?.shown ?? [];
  const top = shown.filter((m) => (m.plays ?? 0) > 0).sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)).slice(0, TOP);
  const openMember = (m: FanClubMember) => { if (m.id !== me?.id) viewFriend(m.id); };

  return (
    <>
      {data && <section className="club51summary">
        <h2>{t('fanclub.eyebrow')}</h2>
        <dl>
          <div><dt>{t('fanclub.statMembers', { n: data.members })}</dt><dd>{data.members}</dd></div>
          <div><dt>{t('fanclub.statPlays', { n: data.plays })}</dt><dd>{data.plays}</dd></div>
          <div><dt>{t('fanclub.statNew')}</dt><dd>{data.newThisWeek}</dd></div>
        </dl>
      </section>}
      {!data && !page.failed && <Loading shape="profile" />}

      {page.failed && !data ? <div className="tile empty" role="status"><p>{t('fanclub.loadError')}</p><button className="btn" onClick={() => void page.reload()}>{t('crash.retry')}</button></div> : data && (
        <>
          {repeated.length > 0 && <div className="sec">
            <h2>{t('fanclub.onRepeat')}</h2>
            <CoverWall row items={repeated.map((track, i) => ({
              key: `${i}-${track.title}`, cover: track.cover, title: track.title, inlineMeta: t('fanclub.listenersN', { n: track.listeners }),
              onClick: () => playQueue(repeated.map(x => ({ title: x.title, artist: name, cover: x.cover, albumId: x.albumId })), i),
            }))} />
          </div>}

          <div className="sec two fc23">
            <div className="club51card">
              <h2>{t('fanclub.topListeners')}</h2>
              {top.length ? (
                <RankRows
                  label={t('fanclub.topListeners')}
                  rows={top.map((m) => ({ id: m.id, name: m.id === me?.id ? t('fanclub.you') : m.name, avatarUrl: m.avatarUrl, amount: m.plays ?? 0, value: t('fanclub.playsN', { n: m.plays ?? 0 }), you: m.id === me?.id }))}
                  onOpen={viewFriend}
                />
              ) : <p className="muted" style={{ fontWeight: 600 }}>{t('fanclub.nothingYet')}</p>}
            </div>

            <div className="tile nt23">
              <h2>{t('fanclub.membersTitle')}</h2>
              {shown.length ? (
                <div className="mg23">
                  {shown.map((m) => (
                    <button key={m.id} onClick={() => openMember(m)} disabled={m.id === me?.id}>
                      <span className="avt" style={userAvatarStyle(m)}>{!m.avatarUrl && <Initial name={m.name} />}</span>
                      <b>{m.id === me?.id ? t('fanclub.you') : m.name}</b>
                      {m.friend && <small>{t('fanclub.friendTag')}</small>}
                    </button>
                  ))}
                </div>
              ) : <p className="muted" style={{ fontWeight: 600 }}>{t('fandoms.beFirst')}</p>}
              {data.hidden > 0 && <p className="muted mh23">{t('fanclub.hiddenN', { n: data.hidden })}</p>}
            </div>
          </div>
        </>
      )}
    </>
  );
}
