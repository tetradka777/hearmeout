'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPlayerProgress } from './playerProgress';
import { fetchTrackPreview, prefetchTrackPreview } from './deezer';
import { configureAmbientAudio, previewStarting } from './audioPreferences';
import { useApp } from './AppContext';

export type QueueTrack = { title: string; artist: string; cover?: string | null; albumId?: string | null; spotifyId?: string | null };

type Status = 'idle' | 'loading' | 'ready' | 'unavailable';

// The Spotify album a queue track belongs to: spotifyId is the album's, and
// a raw Spotify albumId works too (the server picks the exact recording).
function albumOf(track: QueueTrack): string | null {
  return track.spotifyId || (track.albumId && /^[0-9A-Za-z]{22}$/.test(track.albumId) ? track.albumId : null);
}

// Look a track up ahead of time so play starts without waiting.
export function prefetchQueueTrack(track: QueueTrack, audio = true): void {
  prefetchTrackPreview(track.artist, track.title, albumOf(track), audio);
}

type PlayerValue = {
  queue: QueueTrack[];
  index: number;
  playing: boolean;
  subscribeProgress: (listener: () => void) => () => void;
  // The exact position right now, read from the audio element: for the
  // ring, which redraws every frame without re-rendering anything.
  getProgress: () => number;
  status: Status;
  currentTrack: QueueTrack | null;
  // Playing without the mini-player (the recap's song of the period, which
  // has its own play button on the page).
  quiet: boolean;
  // loop: the same preview starts over when it ends (the recap's song).
  playQueue: (tracks: QueueTrack[], startIndex: number, opts?: { quiet?: boolean; loop?: boolean }) => void;
  toggle: () => void;
  next: () => void;
  // The one before in the queue (a swipe on the bar); the start of the
  // same one when it's the first.
  prev: () => void;
  close: () => void;
};

const PlayerContext = createContext<PlayerValue | null>(null);
const ProgressContext = createContext<ReturnType<typeof createPlayerProgress> | null>(null);

export function usePlayerProgress(): number {
  const progress = useContext(ProgressContext);
  if (!progress) throw new Error('usePlayerProgress must be used within PlayerProvider');
  return useSyncExternalStore(progress.subscribe, progress.getSnapshot, () => 0);
}

// What a play control for a track carries as data-pl, so the bar can tell
// whether the playing track's own control is on screen (useTrackOnScreen).
export const trackKey = (t: { title: string; albumId?: string | null }) => `${t.title}|${t.albumId ?? ''}`;

export function usePlayer(): PlayerValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}

// Single global preview player — one <audio> element shared by both the
// mobile and desktop shells (which are both mounted at once), driving a
// docked transport bar instead of the old per-component CirclePlayer
// islands. Auto-advances through the queue when a preview ends.
export function PlayerProvider({ children }: { children: ReactNode }) {
  const { me } = useApp();
  const [owner, setOwner] = useState(me?.id);
  const [queue, setQueue] = useState<QueueTrack[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progressStore] = useState(createPlayerProgress);
  const [status, setStatus] = useState<Status>('idle');
  const [quiet, setQuiet] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestToken = useRef(0);

  const currentTrack = queue[index] ?? null;

  const advance = useCallback(() => {
    setIndex((i) => {
      if (i + 1 < queue.length) return i + 1;
      setPlaying(false);
      return i;
    });
  }, [queue.length]);

  useEffect(() => {
    const track = queue[index];
    const audio = audioRef.current;
    if (!track || !audio) return;
    const myToken = ++requestToken.current;
    audio.pause();
    setStatus('loading');
    progressStore.set(0);
    fetchTrackPreview(track.artist, track.title, albumOf(track))
      .then((tr) => {
        if (requestToken.current !== myToken) return;
        if (!tr) {
          setStatus('unavailable');
          if (index + 1 < queue.length) advance();
          return;
        }
        setStatus('ready');
        audio.src = tr.preview;
        if (!document.hidden) {
          configureAmbientAudio();
          audio.play().catch(() => {});
        }
        // The next one in the queue is looked up meanwhile (not downloaded).
        const after = queue[index + 1];
        if (after) prefetchQueueTrack(after, false);
      })
      .catch(() => { if (requestToken.current === myToken) setStatus('unavailable'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, index]);

  const playQueue = useCallback((tracks: QueueTrack[], startIndex: number, opts?: { quiet?: boolean; loop?: boolean }) => {
    requestToken.current++;
    window.dispatchEvent(new Event(previewStarting));
    if (audioRef.current) audioRef.current.loop = !!opts?.loop;
    setQuiet(!!opts?.quiet);
    setQueue(tracks);
    setIndex(Math.max(0, Math.min(startIndex, tracks.length - 1)));
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack || status !== 'ready') return;
    if (audio.paused) {
      configureAmbientAudio();
      window.dispatchEvent(new Event(previewStarting));
      audio.play().catch(() => {});
    }
    else audio.pause();
  }, [currentTrack, status]);

  // Manual "Next" (prototype's mini-player, spec 3.18/B11) — same bounds
  // check as auto-advance-on-ended, just triggerable from a button too.
  const next = useCallback(() => advance(), [advance]);
  const prev = useCallback(() => {
    if (index > 0) { setIndex(index - 1); return; }
    const audio = audioRef.current;
    if (audio && status === 'ready') { configureAmbientAudio(); window.dispatchEvent(new Event(previewStarting)); audio.currentTime = 0; audio.play().catch(() => {}); }
  }, [index, status]);

  // "✕" close (spec 3.18/B11): the mini-player has no way to dismiss
  // itself today, so it stays docked until a full page reload. Clearing
  // the queue drops `currentTrack` to null, which is what both the
  // mini-player and the shell's `hasmp` bottom-padding key off of.
  const close = useCallback(() => {
    requestToken.current++;
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.loop = false;
    setQueue([]);
    setIndex(0);
    setPlaying(false);
    setQuiet(false);
    progressStore.set(0);
  }, [progressStore]);

  // Leaving the site stops the music: switching to another tab or app, or
  // locking the phone, pauses it (the bar stays, so it can be resumed);
  // signing out clears the player.
  useEffect(() => {
    const pause = () => { if (document.hidden) audioRef.current?.pause(); };
    const pauseNow = () => audioRef.current?.pause();
    document.addEventListener('visibilitychange', pause);
    window.addEventListener('pagehide', pauseNow);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      window.removeEventListener('pagehide', pauseNow);
    };
  }, []);
  // Clear the previous listener's queue before a new account can see it.
  if (owner !== me?.id) {
    setOwner(me?.id);
    setQueue([]);
    setIndex(0);
    setPlaying(false);
    setQuiet(false);
    setStatus('idle');
  }
  useEffect(() => {
    const audio = audioRef.current;
    const token = requestToken;
    return () => {
      token.current++;
      audio?.pause();
      if (audio) audio.loop = false;
      progressStore.set(0);
    };
  }, [me?.id, progressStore]);

  const getProgress = useCallback(() => {
    const a = audioRef.current;
    return a && a.duration ? Math.min(1, a.currentTime / a.duration) : 0;
  }, []);

  const value = useMemo<PlayerValue>(() => ({
    queue, index, playing, subscribeProgress: progressStore.subscribe, getProgress, status, currentTrack, quiet, playQueue, toggle, next, prev, close,
  }), [queue, index, playing, progressStore, getProgress, status, currentTrack, quiet, playQueue, toggle, next, prev, close]);

  return (
    <PlayerContext.Provider value={value}><ProgressContext.Provider value={progressStore}>
      {children}
      <audio
        ref={audioRef}
        onPlay={() => setPlaying(true)}
        onPause={() => { progressStore.set(getProgress()); setPlaying(false); }}
        onSeeked={() => progressStore.set(getProgress())}
        onEnded={() => advance()}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration) progressStore.set(el.currentTime / el.duration);
        }}
      />
    </ProgressContext.Provider></PlayerContext.Provider>
  );
}
