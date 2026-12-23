'use client';

import { useRef, useState } from 'react';
import { useApp } from '@/lib/AppContext';
import { SETTINGS_SECTION_EVENT } from '@/lib/uiEvents';
import { storeJson } from '@/lib/cachedJson';
import { RateQueueModal } from './RateQueue';

// importHtml(): three steps, a file button, and a report after the upload.
export function ImportTile() {
  const { t, importStreamingHistory } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ files: number; imported: number; skipped: number; errors: string[] } | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const onFiles = async (files: File[]) => {
    if (!files.length || busy) return;
    setBusy(true);
    setReport(null);
    const res = await importStreamingHistory(files);
    setBusy(false);
    if (res) setReport({ files: files.length, imported: res.imported, skipped: res.skipped, errors: res.errors || [] });
    // The rating queue from the history just imported (not a 5-minute-old copy).
    if (res?.imported) {
      const q = await fetch('/api/rate-queue?fresh=1').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (q) storeJson('/api/rate-queue', q);
    }
    if (inputRef.current) inputRef.current.value = '';
  };
  return (
    <div className="tile t-soft2 imp">
      <h3>{t('profile.importTitle')}</h3>
      <ol>
        <li>
          {t('settings.importStep1')}{' '}
          <a href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener noreferrer" style={{ fontWeight: 800, textDecoration: 'underline' }}>{t('import.openSpotify')} ↗</a>
        </li>
        <li>{t('settings.importStep2')}</li>
        <li>{t('settings.importStep3Pre')} <b>Streaming_History_Audio_*.json</b> {t('settings.importStep3Post')}</li>
      </ol>
      <label className="btn" htmlFor="impfile" tabIndex={0} role="button" aria-disabled={busy}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}>
        {busy ? t('profile.importUploading') : t('settings.importChoose')}
      </label>
      <input ref={inputRef} type="file" id="impfile" accept=".json,application/json" multiple hidden onChange={(e) => onFiles(Array.from(e.target.files || []))} />
      {report && (
        <div className="rep" role="status">
          <b>{t('settings.importFinished')}</b><br />
          {t('settings.importReport', { files: report.files, plays: report.imported.toLocaleString(), skipped: report.skipped })}
          {report.errors.length > 0 && <><br /><span className="ferr" style={{ display: 'inline' }}>{t('settings.importErrors', { list: report.errors.join(', ') })}</span></>}
          {report.imported > 0 && <><br /><button className="btn" style={{ marginTop: 10 }} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setQueueOpen(true); }}>{t('queue.afterImport')}</button></>}
        </div>
      )}
      {queueOpen && <RateQueueModal onClose={() => setQueueOpen(false)} />}
    </div>
  );
}

// Home: while the account has only a few plays, suggest importing the
// Spotify history (that is where stats, recaps and match get their data).
// Goes once there are enough plays, or for good once dismissed.
const NUDGE_OFF_KEY = 'hmo-import-nudge-off';
const NUDGE_BELOW_PLAYS = 1000;

export function ImportNudge() {
  const { t, me, showScreen } = useApp();
  const [off, setOff] = useState(() => {
    try { return typeof window !== 'undefined' && localStorage.getItem(NUDGE_OFF_KEY) === '1'; } catch { return false; }
  });
  if (!me || off || (me.playsCount ?? 0) >= NUDGE_BELOW_PLAYS) return null;
  const dismiss = () => {
    setOff(true);
    try { localStorage.setItem(NUDGE_OFF_KEY, '1'); } catch { /* fine: hidden for this visit */ }
  };
  return (
    <div className="import61">
      <h3>{t('import.nudgeTitle')}</h3>
      <div className="acts">
        <button className="btn" data-action61="secondary" onClick={() => { showScreen('settings'); window.dispatchEvent(new CustomEvent(SETTINGS_SECTION_EVENT, { detail: 'connections' })); }}>{t('import.nudgeCta')}</button>
        <button className="btn ghost" data-action61="quiet" onClick={dismiss}>{t('import.nudgeLater')}</button>
      </div>
    </div>
  );
}

// connRows(ob): Spotify / Apple Music (soon) / Last.fm (soon), each with a
// coloured letter badge, a status line and its buttons. In onboarding
// (`onboarding`) a connected account shows no Sync / Disconnect.
export function ConnectionRows({ onboarding = false }: { onboarding?: boolean }) {
  const { t, me, syncSpotify, onSpotifyConnected, showToast } = useApp();
  if (!me) return null;
  const disconnect = async () => {
    if(!window.confirm('Stop Spotify sync and request deletion of data covered by this connection? You can also revoke access in Spotify.'))return;
    const res = await fetch('/api/auth/spotify', { method: 'DELETE' });
    if (!res.ok) { showToast(t('settings.disconnectFailed')); return; }
    await onSpotifyConnected();
    showToast(t('settings.disconnected'));
  };
  const rows: { id: string; letter: string; name: string; soon: boolean }[] = [
    { id: 'spotify', letter: 'S', name: 'Spotify', soon: false },
    { id: 'apple', letter: 'A', name: 'Apple Music', soon: true },
    { id: 'lastfm', letter: 'L', name: 'Last.fm', soon: true },
  ];
  return (
    <>
      {rows.map((c) => {
        const on = c.id === 'spotify' && me.connections.spotify;
        const allowed = c.id === 'spotify' && me.connections.spotifyTester === true;
        return (
          <div className="conn" key={c.id}>
            <span className="lg provider81">{c.letter}</span>
            <div className="g"><b>{c.name}</b><br /><small className="muted" style={{ fontWeight: 600 }}>{c.soon ? t('settings.comingSoon') : on ? (allowed ? t('settings.connected') : t('settings.testersOnly')) : allowed ? t('settings.notConnected') : t('settings.testersOnly')}</small></div>
            {c.soon ? <button className="btn ghost" disabled>{t('settings.soon')}</button>
              : on ? (onboarding ? null : <div className="acts">{allowed && <button className="btn ghost" onClick={() => syncSpotify()}>{t('profile.syncNow')}</button>}<button className="btn ghost" onClick={disconnect}>{t('settings.disconnect')}</button></div>)
              : allowed ? <a className="btn" href="/api/auth/spotify" onClick={e=>{if(!window.confirm('Continue to Spotify? HearMeOut will store access tokens and sync recent plays for listening history and music features. Disconnecting stops future sync but does not erase existing imports.'))e.preventDefault()}}>{t('settings.connect')}</a> : null}
          </div>
        );
      })}
    </>
  );
}
