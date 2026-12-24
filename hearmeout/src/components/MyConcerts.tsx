'use client';


import { useMotionVariant } from '@/lib/useMotionVariant';
import { useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import { CONCERT_ATTENDANCE_URL, type ConcertAttendance, type ConcertStatus } from '@/lib/concertAttendance';
import { toLocale } from '@/lib/i18n';

export function MyConcerts() {
  const { t, me, language, showScreen } = useApp();
  const { data, failed, reload } = useCachedJson<ConcertAttendance[]>(me ? CONCERT_ATTENDANCE_URL : null, { sensitive: true });
  const [filter, setFilter] = useState<ConcertStatus>('going');
  const filterMotion = useMotionVariant(`${filter}:${data?'ready':failed?'failed':'loading'}`);
  const [pending, setPending] = useState(false);
  const [failedSave, setFailedSave] = useState(false);

  async function change(method: 'PUT' | 'DELETE', entry?: Omit<ConcertAttendance, 'id'>, id?: string) {
    setPending(true);
    setFailedSave(false);
    try {
      const url = id ? CONCERT_ATTENDANCE_URL + '?id=' + encodeURIComponent(id) : CONCERT_ATTENDANCE_URL;
      const response = await fetch(url, {
        method,
        ...(entry ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) } : {}),
      });
      if (!response.ok) throw new Error('concert write failed');
      const saved = method === 'PUT' ? await response.json() as ConcertAttendance : null;
      await reload();
      if (saved) {
        setFilter(saved.status);

      }
    } catch {
      setFailedSave(true);
    } finally {
      setPending(false);
    }
  }


  const rows = (data ?? []).filter(entry => entry.status === filter).sort((a, b) =>
    filter === 'going' ? a.show_date.localeCompare(b.show_date) : b.show_date.localeCompare(a.show_date));
  const date = new Intl.DateTimeFormat(toLocale(language), { dateStyle: 'medium', timeZone: 'UTC' });

  return <section className="concert53 sec">
    <div className="concert53head">
      <h2>{t('concertLog.title')}</h2>
      <button className="btn ghost" type="button" disabled={pending} onClick={()=>showScreen('concertAdd')}>{t('concertLog.add')}</button>
    </div>
    {failedSave && <p role="alert">{t('concertLog.saveError')}</p>}
    <div className="chips" role="group" aria-label={t('concertLog.status')}>
      {(['going', 'attended'] as const).map(status => <button key={status} className={'chip' + (filter === status ? ' on' : '')}
        aria-pressed={filter === status} onClick={() => setFilter(status)}>{t(status === 'going' ? 'concertLog.going' : 'concertLog.attended')}</button>)}
    </div>
    {!data ? (failed
      ? <button className="btn ghost" onClick={() => void reload()}>{t('crash.retry')}</button>
      : <p role="status" data-motion-loading>{t('app.loading')}</p>)
      : !rows.length ? <div className="tile empty" data-motion-panel={filterMotion}><p>{t('concertLog.empty')}</p></div>
      : <ul className="concert53list" data-motion-panel={filterMotion}>
        {rows.map(entry => <li key={entry.id} className="tile">
          <div className="concert53info">
            <h3>{entry.artist}</h3>
            <time dateTime={entry.show_date}>{date.format(new Date(entry.show_date + 'T00:00:00Z'))}</time>
            {(entry.venue || entry.city) && <p>{[entry.venue, entry.city].filter(Boolean).join(' · ')}</p>}
          </div>
          <div className="acts">
            <button type="button" className="btn ghost" disabled={pending}
              onClick={() => void change('PUT', { ...entry, status: entry.status === 'going' ? 'attended' : 'going' })}>
              {t(entry.status === 'going' ? 'concertLog.markAttended' : 'concertLog.markGoing')}
            </button>
            <button type="button" className="btn ghost" disabled={pending} onClick={() => void change('DELETE', undefined, entry.id)}>{t('friend.remove')}</button>
          </div>
        </li>)}
      </ul>}
  </section>;
}
