# HMO-28 · Interaction review

Baseline 493548b. Local only. The visual reference available for this pass was the 3.47 s Superfan recording of December 22. At 0.25 s the search field and placeholders are present, around 0.75 s the feature resolves before the next row. From 2.25 to 2.75 s friends appear before groups. Transfer that independence, without waiting for a timer or sequencing every item.

## Decisions by surface

| Surface | Motion | Keep still |
| --- | --- | --- |
| Home, stats, concerts and reviews | Shorter route fade, preserve the section change and tab indicator. Reveal the first reviews, stats summary and recent rows. | Dock, ticker updates, Year in Review geometry, fixed artwork. |
| Discover and results | First six eligible items per shelf get a short lift and fade when mounted. Filter changes transition the panel. Late people results now reveal locally. | Search input, already readable results, pagination beyond the first batch. |
| Social, friends, groups, fan clubs | Portraits settle, group rows and artist cards resolve independently. Group header enters with page direction. | Empty fan-club guidance, invitation fields, changes in member counts. |
| Album, track list, scoring | Cover and title retain their entrance. Track summary and disclosure, record, score and tag list have local transitions. | Backdrop, textarea, footer, slider drags. No scale on the editor as a whole. |
| Rating queue | Progress uses scaleX after confirmed progress. Preserve selection order on refresh and after skip. | No motion while waiting for a save to succeed. |
| Artist and concerts | Portrait entrance, tab replacement, concert identity and first four dates. Preserve the existing fade on festival detail, ticket search, confirmation and manual entry. | Ticket links remain usable immediately. Re-selecting the active tab should not replay. |
| Recap, listening stats and history | Header, existing period and filter transitions. Song cover opens album, artist name opens artist. | Data values, chart axes, scrolling lists, artwork. No count-up. |
| Profile, friend, match, swap | Keep existing profile intro, panel changes, route transitions and dialog motion. | Inputs, drafts, saved scroll and live playback. |
| Notifications, edit profile, profile settings, settings, trust | Global route, switch and press feedback. Keep existing sheets, restore login focus before paint. | Legal wording, error messages, live badge changes, disabled actions. |
| Launch, recovery, year stories, public pages | Retain purpose-specific motion. | No new welcome delay, no additional animation on static documents. |

## QA boundaries

Local Next dev with intercepted synthetic data in Chrome and Playwright WebKit. Route harness uses history events at 390 and 1280, not physical devices. It includes empty and failed responses. Separate interaction harness uses actual controls, including opening the first artist tab before switching to popular, which starts selected. Queue regression at 320, 390 and 1280 in Chrome. The gallery contains intermediate route captures, not a guarantee of final state for each screen. The video is the later touch run. No live accounts, native Safari, standalone PWA, screen reader or field performance measurements. Not all moderation, account recovery paths, private groups and nested menus were exercised end to end.

## Local checks

Use a clean project directory with no live credentials. Run npm test, npm run lint, tsc --noEmit -p . and npm run build. In a separate process use Next dev on 127.0.0.1 port 3137. Set HMO_TEST_URL to http://127.0.0.1:3137, HMO_WEBKIT=1 and HMO_EXPECT_NEW=1. Run node against e2e/motion24-app.mjs, e2e/motion25-interactions.mjs, e2e/hmo25-real-actions.mjs and e2e/hmo27-queue-recap.mjs. HMO_CAPTURE is an optional screenshot directory for the route run.
