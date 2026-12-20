'use client';

import { useState, type FormEvent } from 'react';
import { useApp } from '@/lib/AppContext';
import { useCachedJson } from '@/lib/cachedJson';
import type { Device } from '@/lib/types';
import type { SoundtrackResult } from '../ProfileSoundtrack';

const endpoint = '/api/profile-soundtrack';

export function ProfileSettingsScreen(_props: { device: Device }) {
  const { me, state } = useApp();
  if (!me || state.activeScreen !== "profileSettings") return null;
  return <SoundtrackSettings key={me.id} />;
}

function SoundtrackSettings() {
  const { t } = useApp();
  const { data, failed, reload } = useCachedJson<SoundtrackResult>(
    endpoint,
    { sensitive: true },
  );
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<'saved' | 'removed' | 'failed' | 'noPreview' | null>(null);
  const [saved, setSaved] = useState<SoundtrackResult | null>(null);
  const track = (saved ?? data)?.track;

  async function change(method: 'PUT' | 'DELETE') {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(endpoint, method === 'DELETE' ? { method } : {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, artist }),
      });
      if (response.status === 422) { setMessage('noPreview'); return; }
      if (!response.ok) throw new Error();
      const result = await response.json() as SoundtrackResult;
      setSaved(result);
      setMessage(method === 'PUT' ? 'saved' : 'removed');
      setTitle('');
      setArtist('');
    } catch {
      setMessage('failed');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void change('PUT');
  }

  return <section className="profileSettings48 functional81">
    <h1 className="big">{t('sound.profileSettings')}</h1>
    <div className="tile t-paper">
      <h2>{t('sound.soundtrack')}</h2>
      <p className="muted">{t('sound.hint')}</p>
      {track && <div className="sound48">
        <div><b>{track.title}</b><span>{track.artist}</span></div>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void change('DELETE')}>{t('sound.remove')}</button>
      </div>}
      {failed && !saved && <button className="btn" type="button" onClick={() => void reload()}>{t('crash.retry')}</button>}
      <form onSubmit={submit}>
        <label>{t('sound.track')}<input className="field" disabled={busy} value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required /></label>
        <label>{t('sound.artist')}<input className="field" disabled={busy} value={artist} onChange={event => setArtist(event.target.value)} maxLength={200} required /></label>
        <button className="btn" disabled={busy || !title.trim() || !artist.trim()}>{t(busy ? 'app.loading' : 'sound.save')}</button>
        {message && <p role="status">{t(`sound.${message}`)}</p>}
      </form>
    </div>
  </section>;
}
