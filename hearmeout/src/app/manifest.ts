import type { MetadataRoute } from 'next';
import { SHELL_LIGHT } from '@/lib/shellTheme';

// Web app manifest: lets phones install HearMeOut to the home screen (own
// icon, no browser bar). Colours are the default Cream-pop palette.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HearMeOut',
    short_name: 'HearMeOut',
    description: 'Rate albums, compare music taste with friends, weekly recaps.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // Installed apps retain their portrait preference. Browser tabs can rotate.
    orientation: 'portrait',
    background_color: SHELL_LIGHT,
    theme_color: SHELL_LIGHT,
    icons: [
      { src: '/brand/red-loop-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/red-loop-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/red-loop-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
