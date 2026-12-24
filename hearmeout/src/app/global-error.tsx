'use client';

// A root layout failure replaces the whole document, including the regular
// providers. The shared recovery frame has no app dependencies.
import './global-error17.css';
import { RecoveryFrame } from '@/components/ui/RecoveryFrame';

export default function GlobalError({ retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  return (
    <html lang="en" className="global-error17" suppressHydrationWarning>
      <head>
        <title>HearMeOut is unavailable</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#070606" />
        <script dangerouslySetInnerHTML={{__html:"try{var a=JSON.parse(localStorage.getItem('hmo-appearance')||'null');if(a&&a.motionEnabled===false)document.documentElement.dataset.motion='off'}catch(e){}"}} />
      </head>
      <body><RecoveryFrame reason="error" retry={retry ?? reset ?? (() => window.location.reload())} home/></body>
    </html>
  );
}
