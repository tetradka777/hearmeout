type LaunchAuth = 'pending' | 'loading' | 'anonymous' | 'ready' | 'error';
type LaunchInput = { auth: LaunchAuth; committed: boolean; finished: boolean; online: boolean; slow: boolean };
export type LaunchPhase = 'mark' | 'waiting' | 'offline' | 'error' | 'reveal' | 'hidden';
export const revealDuration = (reducedMotion: boolean) => reducedMotion ? 0 : 640;
export function launchPhase({auth, committed, finished, online, slow}: LaunchInput): LaunchPhase {
  if (auth === 'error') return online ? 'error' : 'offline';
  if (finished) return 'hidden';
  if (committed && auth !== 'loading') return 'reveal';
  if (!online) return 'offline';
  return slow ? 'waiting' : 'mark';
}