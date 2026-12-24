'use client';
import { useMotionVariant } from '@/lib/useMotionVariant';
import { Initial } from './ui/Initial';

import { useApp } from '@/lib/AppContext';
import { useAlbums } from '@/lib/useAlbum';
import { useSwipeDeck } from '@/lib/useSwipeDeck';
import { useImageMaterial } from '@/lib/imageColor';
import { fmtHours } from '@/lib/numberFormat';
import { shortTitle, userAvatarStyle } from '@/lib/format';
import { pluralForKey } from '@/lib/i18n';
import type { ApiUser, GroupLeaderboardPeriod, GroupVoteState } from '@/lib/types';
import { CoverArt } from './ui/CoverArt';
import { ArtistName } from './ui/ArtistName';
import { RankRows } from './ui/RankRows';

const Face = ({ u }: { u: { name: string; avatarUrl: string | null } }) => (
  <span className="dot" style={{ ...userAvatarStyle(u), backgroundSize: 'cover' }}>{!u.avatarUrl && <Initial name={u.name} />}</span>
);

// The album-of-the-month vote, made like "picks from friends": one candidate
// at a time on its own colour surface — swipe the cover or tap the dots — with
// its votes, the faces of the members who voted for it and the vote button.
export function GroupVoteCard({ vote, title, ends, onVote }: {
  vote: GroupVoteState;
  title: string;
  ends: string;
  onVote: (albumId: string) => void;
}) {
  const { t, language, openAlbum, spotifyCovers } = useApp();
  const known = useAlbums(vote.candidates.map((c) => c.albumId));
  const deck = useSwipeDeck(known.length);
  const currentAlbum = known[deck.i]?.album;
  const cover = currentAlbum ? spotifyCovers[currentAlbum.id] || currentAlbum.cover : undefined;
  const { style, pending } = useImageMaterial(cover);
  const total = vote.candidates.reduce((s, c) => s + c.count, 0);

  const head = (
    <div className="hd">
      <h2>{title}</h2>
      <small className="muted">{ends}</small>
    </div>
  );
  if (!vote.candidates.length) {
    return (
      <section className="sh14 gv22">
        {head}
        <div className="tile t-ink group41empty"><p className="muted" style={{ fontWeight: 600, margin: 0 }}>{t('groups.noCandidates')}</p></div>
      </section>
    );
  }
  if (!known.length) return <section className="sh14 gv22">{head}<div className="tile t-ink crd0" /></section>;

  const { i, many, show } = deck;
  const { id, album } = known[i];
  const c = vote.candidates.find((x) => x.albumId === id)!;
  const voters: ApiUser[] = c.voters ?? [];
  const mine = vote.myVote === id;
  const pct = total ? Math.round((c.count / total) * 100) : 0;
  const lead = c.count > 0 && vote.candidates.every((x) => x.count <= c.count);
  const who = !voters.length ? t('groups.noVotesYet')
    : voters.length === 1 ? t('groups.votedBy', { name: voters[0].name })
    : t('groups.votedByMany', { name: voters[0].name, n: voters.length - 1 });

  return (
    <section className="sh14 fp20 gv22">
      {head}
      <div className="tile t-material58 crd" style={style} data-material-pending={pending || undefined}>
        <div key={id} className={deck.inClass} style={deck.inStyle}>
          <div className="l">
            <button className={`cv${many ? ' sw' : ''}`} aria-label={album.title} {...deck.handlers} onClick={() => { if (deck.tapped()) openAlbum(album.id); }}>
              <CoverArt url={cover} fallbackLetter={album.artist[0] || '?'} className="cov" px={300} style={{ width: '100%', height: '100%' }} />
            </button>
            <button className="tt" onClick={() => openAlbum(album.id)}>{shortTitle(album.title)}</button>
            <span className="ar"><ArtistName name={album.artist} id={album.artistId} size={15} /></span>
          </div>
          <div className="r">
            <span className="sc">{pct}%</span>
            <small className="cnt">
              {lead && <><i className="ic ic-medal" aria-hidden="true" /> </>}
              {t('groups.voteCount', { count: c.count, word: pluralForKey(language, c.count, 'groups.voteOne', 'groups.voteFew', 'groups.voteMany') })}
            </small>
            {voters.length > 0 && (
              <span className="fans" aria-hidden="true">{voters.slice(0, 4).map((u) => <Face key={u.id} u={u} />)}</span>
            )}
            <small className="who">{who}</small>
            <button className={`vb22${mine ? ' on' : ''}`} aria-pressed={mine} onClick={() => onVote(id)}>
              {mine ? <><i className="ic ic-check" aria-hidden="true" /> {t('groups.yourVote')}</> : t('groups.voteBtn')}
            </button>
          </div>
        </div>
        {many && (
          <div className="pnv dots" role="group" aria-label={title}>
            {known.map((k, n) => <button key={k.id} className={n === i ? 'on' : ''} aria-label={`${n + 1}`} aria-current={n === i} onClick={() => show(n, n > i ? 'up' : 'down')} />)}
          </div>
        )}
      </div>
    </section>
  );
}

// "Who listened most" as a row of columns, one per member: the height is
// their hours against the leader's, the hours on top, the face and name
// under it; the leader's column is solid, yours is ringed.
export function GroupListenRace({ rows, period, onPeriod, meId, onOpen }: {
  rows: { user: ApiUser; hours: number }[];
  period: GroupLeaderboardPeriod;
  onPeriod: (p: GroupLeaderboardPeriod) => void;
  meId: string;
  onOpen: (id: string) => void;
}) {
  const { t } = useApp();
  const total = rows.reduce((s, r) => s + r.hours, 0);
  const periodMotion = useMotionVariant(period);
  return (
    <section className="sh14 lr22">
      <div className="hd">
        <h2>{t('groups.leaderboard')}</h2>
        <div className="chips" style={{ margin: 0 }} role="group" aria-label={t('recap.periodLabel')}>
          <button className={`chip${period === 'week' ? ' on' : ''}`} aria-pressed={period === 'week'} onClick={() => onPeriod('week')}>{t('stats.thisWeek')}</button>
          <button className={`chip${period === 'month' ? ' on' : ''}`} aria-pressed={period === 'month'} onClick={() => onPeriod('month')}>{t('stats.thisMonth')}</button>
        </div>
      </div>
      <div className="tile nt23 crd" data-motion-panel={periodMotion}>
        <p className="tot"><b>{fmtHours(total)}{t('unit.h')}</b> {t('groups.togetherHours')}</p>
        <RankRows
          exactBars
          label={t('groups.leaderboard')}
          rows={rows.map((r) => ({ id: r.user.id, name: r.user.name, avatarUrl: r.user.avatarUrl, amount: r.hours, value: `${fmtHours(r.hours)}${t('unit.h')}`, you: r.user.id === meId }))}
          onOpen={onOpen}
        />
      </div>
    </section>
  );
}
