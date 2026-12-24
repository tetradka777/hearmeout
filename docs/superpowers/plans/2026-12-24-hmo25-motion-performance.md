# HMO-25 – motion, recovery and startup performance

## User acceptance
Animations must accompany the actual visible screen/card content and section changes, not merely a loading skeleton. Cover album/artist/recap/concert/festival/rating/review/profile/settings/notifications/year review and all actual controls. Keep the approved visual identity and responsive, direct input. Respect reduced-motion and the account toggle. Redesign technical states with a deliberate branded motif rather than text on an empty page. Improve performance without changing the existing free host, auth protections or database.

## Findings and changes
- HMO-24's CSS page entrance sometimes ran on loading placeholders; real data appeared after that animation. Custom role=link and label-based controls were not covered by the old click-only handler. Concert result/selection/manual form, delayed festival details, and weekly recap content were reproduced with missing motion by real UI clicks. HMO-25 adds a bounded active-screen content observer, explicit section tokens, press/release feedback (including custom links, native checkbox/radio labels and keyboard activation), directional annual chapters and a correct review-audience disclosure. An extra regression test caught duplicate CSS/WAAPI fades; one entrance is now used when a panel already has an active CSS animation. No route root is translated; scroll anchors, fixed/sticky descendants, focus and reduced-motion behavior are preserved.
- Boot previously blocked on full authenticated self profile (profile statistics, genre aggregation, email and other reads). The fast authenticated /api/me?bootstrap=1 keeps current database-backed session/cohort checks and core identity/preferences/friends, with explicit pending details; the original full /api/me remains compatible, defers until first usable paint, merges fields only for the current valid account, and applies 401/428 denial. Secondary queries, timezone update and offscreen expensive card reads no longer compete before usability. No personalized content served from a shared cache and no database migrations.
- New recovery design "Interlude / Side B": responsive record, red brand mark, state-specific accent, status and actionable buttons, honest offline/error/missing/waiting states. The offline standalone file embeds the same style and original mark, payload 47,435 bytes vs approximately 80,698 previously. Offline cache v5. First launch centered red logo then wordmark remains unchanged.

## Measurements (local synthetic, not a production SLA)
Both actual retained HMO-24 build and HMO-25 production build were exercised in Chromium mobile viewport. All network data was synthetic, external requests/media blocked; no credentials or real user records used. Fixed full-profile latency / fast-bootstrap latency and three runs each.

| Synthetic delay | HMO-24 median wall to usable | HMO-25 median wall to usable | Reduction |
| --- | ---: | ---: | ---: |
| 3000 / 400 ms | 4482 ms | 1882 ms | 58.0% |
| 1800 / 250 ms | 3500 ms | 1352 ms | 61.4% |

Requests dispatched before observed interactive DOM decreased from 22 (one was timezone PATCH) to 6. Full profile GET and secondary APIs begin after interactive paint. Warm public GET from owner's Windows before changes was about 0.86s total; health 1.10s. These public numbers do not measure authenticated production startup. Existing Render Free idle wake-up remains outside client control (official https://render.com/docs/free); no paid service or hosting migration.

## QA
- Full unit suite (322 tests), strict ESLint, TypeScript, Next production webpack build (dummy env).
- Local `e2e/hmo25-real-actions.mjs`: real clicks, not synthetic history jumps; both Chromium and WebKit. Delayed festival/recap/album, rating + review disclosure + tag expansion, artist and all tabs, bell, every profile/settings tab, concert search/select/manual, Year Review navigation. Strict mode demands zero missing animations and no page errors.
- Existing route and modal matrix `motion24-app.mjs`, CSS regression `motion24.mjs`, new `motion25-interactions.mjs`: Chromium/WebKit 390/1280, reduced motion and disabled account setting, quick taps/control feedback, late content release without duplicate fade.
- `recovery25.mjs`: 30 cases across both engines, 320/390/1280 widths; visual review of 36 screenshots, correct standalone states and original mark. `hmo25-technical-app.mjs` real compiled 404, offline/online, centered startup mark, prolonged waiting/reveal and error on both engines.
- `hmo25-bootstrap-auth.mjs`: real compiled two-phase startup using test data; deferred recovery email merged; revoked full session correctly closed shell on both engines.
- Physical phone and actual existing-account sign-in not exercised automatically. Existing account data/host untouched. No protected audio fetched/played; QA footage uses synthetic data and no sound.
