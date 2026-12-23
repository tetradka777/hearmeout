'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/lib/AppContext';

// Picks up the ?spotify=connected / ?spotify_error=... redirect from
// /api/auth/callback/spotify, reflects it into app state, then strips the
// query string so a refresh doesn't replay the toast.
export function OAuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, showToast, showScreen, onSpotifyConnected } = useApp();

  useEffect(() => {
    const connected = searchParams.get('spotify');
    const error = searchParams.get('spotify_error');
    if (connected === 'connected') {
      onSpotifyConnected();
      showScreen('profile');
      showToast(t('toast.spotifyConnected'));
      router.replace('/');
    } else if (error) {
      showScreen('profile');
      showToast(error === 'testers_only' ? t('settings.testersOnly') : error === 'slots_full' ? t('toast.spotifySlotsFull') : t('toast.spotifyConnectFailed'));
      router.replace('/');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  return null;
}
