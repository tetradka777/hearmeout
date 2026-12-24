'use client';

// A root layout failure replaces the whole document, including the regular
// styles and providers. This tiny fallback must not depend on either.
/* eslint-disable @next/next/no-img-element -- local lightweight brand mark, no optimizer dependency on a crash page */
import './global-error17.css';

export default function GlobalError({ retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  return (
    <html lang="en" className="global-error17" suppressHydrationWarning>
      <head><title>HearMeOut is unavailable</title><meta name="robots" content="noindex, nofollow" /><script dangerouslySetInnerHTML={{__html:"try{var a=JSON.parse(localStorage.getItem('hmo-appearance')||'null');if(a&&a.motionEnabled===false)document.documentElement.dataset.motion='off'}catch(e){}"}} /></head>
      <body>
        <main>
          <img src="/hmo-loop.png" alt="" width={76} height={76} />
          <div role="alert">
            <h1>Couldn&apos;t open HearMeOut.</h1>
            <p>Something went wrong. Try again in a moment.</p>
          </div>
          <button type="button" onClick={retry ?? reset ?? (() => window.location.reload())}>try again</button>
          {/* A full navigation avoids depending on the failed layout. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">back to home</a>
        </main>
      </body>
    </html>
  );
}