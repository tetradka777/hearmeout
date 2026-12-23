import { Suspense } from 'react';
import { homeMetadata, siteSchema } from '@/lib/siteMeta';

import { AppProvider } from '@/lib/AppContext';
import { PlayerProvider } from '@/lib/PlayerContext';
import { AppGate } from '@/components/AppGate';
import { OAuthCallbackHandler } from '@/components/OAuthCallbackHandler';

export const metadata = homeMetadata();

export default function Home() {
  return (
    <AppProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteSchema()).replace(/</g, '\\u003c') }} />
      <PlayerProvider>
        <Suspense fallback={null}>
          <OAuthCallbackHandler />
        </Suspense>
        <AppGate />
      </PlayerProvider>
    </AppProvider>
  );
}
