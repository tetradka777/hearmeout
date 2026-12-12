'use client';

import { useEffect, useRef, useState } from 'react';
import { useCachedJson } from '@/lib/cachedJson';
import { canAutoplayAudio, configureAmbientAudio, previewStarting, useAutoplay } from '@/lib/audioPreferences';

export type Soundtrack = { title: string; artist: string; preview: string | null };
export type SoundtrackResult = { track: Soundtrack | null };

export function ProfileSoundtrack({ userId, label, play, pause, active = true, occupied = false }: {
  userId: string; label: string; play: string; pause: string; active?: boolean; occupied?: boolean;
}) {
  const url = active ? '/api/profile-soundtrack?id=' + encodeURIComponent(userId) : null;
  const { data } = useCachedJson<SoundtrackResult>(url, { sensitive: true });
  const track = data?.track;
  const preview = track?.preview;
  const audio = useRef<HTMLAudioElement>(null);
  const started = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const autoplay = useAutoplay();

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    if (!active || occupied || (!autoplay && started.current === preview)) element.pause();
    if (!active || !preview || started.current === preview || occupied || !autoplay || document.hidden || !canAutoplayAudio()) return;
    started.current = preview;
    void element.play().catch(() => {});
  }, [active, autoplay, occupied, preview]);

  useEffect(() => {
    if (!active) started.current = null;
    const element = audio.current;
    const stop = () => element?.pause();
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener(previewStarting, stop);
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', hide);
    return () => {
      stop();
      window.removeEventListener(previewStarting, stop);
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [active, preview]);

  if (!active || !track || !preview) return null;
  return <section className="sound48" aria-label={label}>
    <div><small>{label}</small><b>{track.title}</b><span>{track.artist}</span></div>
    <audio key={preview} ref={audio} src={preview} preload="none" onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <button className="ib" disabled={occupied} aria-label={playing ? pause : play} onClick={() => {
      const element = audio.current;
      if (!element) return;
      if (!element.paused) { element.pause(); return; }
      configureAmbientAudio();
      void element.play().catch(() => {});
    }}><i className={playing ? 'ic ic-pause' : 'ic ic-play'} aria-hidden="true" /></button>
  </section>;
}
