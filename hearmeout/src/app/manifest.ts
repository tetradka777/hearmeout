import type { MetadataRoute } from 'next';
import { SHELL_DARK } from '@/lib/shellTheme';

// Web app manifest: lets phones install HearMeOut to the home screen (own
// icon, no browser bar). Match the document before hydration.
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
    background_color: SHELL_DARK,
    theme_color: SHELL_DARK,
    icons: [
      { src: '/brand/red-loop-black-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/red-loop-black-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/red-loop-black-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
