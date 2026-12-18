'use client';

import { ConcertRequest } from './redesign/CreateSheet';
import { useContext, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import { CONCERT_ATTENDANCE_URL, type ConcertAttendance, type ConcertStatus } from '@/lib/concertAttendance';
import { toLocale } from '@/lib/i18n';

export function MyConcerts() {
  const { t, me, language } = useApp();
  const { data, failed, reload } = useCachedJson<ConcertAttendance[]>(me ? CONCERT_ATTENDANCE_URL : null, { sensitive: true });
  const [filter, setFilter] = useState<ConcertStatus>('going');
  const requested = useContext(ConcertRequest);
  const form = useRef<HTMLFormElement>(null);
  const [formOpen, setFormOpen] = useState(!!requested);
  useLayoutEffect(() => {
    if (!requested) return;
    if (!formOpen) {
      const frame = requestAnimationFrame(() => setFormOpen(true));
      return () => cancelAnimationFrame(frame);
    }
    form.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    form.current?.querySelector('input')?.focus({ preventScroll: true });
    requested();
  }, [requested, formOpen]);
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
        setFormOpen(false);
      }
    } catch {
      setFailedSave(true);
    } finally {
      setPending(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void change('PUT', {
      artist: String(fields.get('artist')),
      venue: String(fields.get('venue')),
      city: String(fields.get('city')),
      show_date: String(fields.get('date')),
      status: fields.get('status') === 'attended' ? 'attended' : 'going',
    });
  }

  const rows = (data ?? []).filter(entry => entry.status === filter).sort((a, b) =>
    filter === 'going' ? a.show_date.localeCompare(b.show_date) : b.show_date.localeCompare(a.show_date));
  const date = new Intl.DateTimeFormat(toLocale(language), { dateStyle: 'medium', timeZone: 'UTC' });

  return <section className="concert53 sec">
    <div className="concert53head">
      <h2>{t('concertLog.title')}</h2>
      <button className="btn ghost" aria-expanded={formOpen} disabled={pending} onClick={() => setFormOpen(!formOpen)}>
        {t(formOpen ? 'diary.cancel' : 'concertLog.add')}
      </button>
    </div>
    {formOpen && <form ref={form} className="concert53form tile" onSubmit={add}>
      <label>{t('concertLog.artist')}<input className="field" name="artist" required maxLength={120} /></label>
      <label>{t('concertLog.date')}<input className="field" name="date" type="date" required min="1900-01-01" max="9999-12-31" /></label>
      <label>{t('concertLog.city')}<input className="field" name="city" maxLength={120} /></label>
      <label>{t('concertLog.venue')}<input className="field" name="venue" maxLength={120} /></label>
      <label>{t('concertLog.status')}<select className="field" name="status" defaultValue={filter}>
        <option value="going">{t('concertLog.going')}</option>
        <option value="attended">{t('concertLog.attended')}</option>
      </select></label>
      <button className="btn" type="submit" disabled={pending}>{t('top4.save')}</button>
    </form>}
    {failedSave && <p role="alert">{t('concertLog.saveError')}</p>}
    <div className="chips" role="group" aria-label={t('concertLog.status')}>
      {(['going', 'attended'] as const).map(status => <button key={status} className={'chip' + (filter === status ? ' on' : '')}
        aria-pressed={filter === status} onClick={() => setFilter(status)}>{t(status === 'going' ? 'concertLog.going' : 'concertLog.attended')}</button>)}
    </div>
    {!data ? (failed
      ? <button className="btn ghost" onClick={() => void reload()}>{t('crash.retry')}</button>
      : <p role="status">{t('app.loading')}</p>)
      : !rows.length ? <div className="tile empty"><p>{t('concertLog.empty')}</p></div>
      : <ul className="concert53list">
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
