# Changelog

## 1.10.1

Patch. User test voiceover drifted off the screen recording. With two tabs open on a test, both recorded the mic into the same chunk numbers and the server kept whichever landed first, scrambling the audio. Now one tab records per session: a second tab waits (Web Locks, or a localStorage heartbeat where those are missing), shows "Other tab" on its mic chip (aria-label "Recording in your other tab. This tab takes over if it closes."), and takes over only when the recording tab stops, navigates away or closes, continuing from the next chunk number. A hidden tab whose mic Safari or iOS ended hands over to a waiting tab and takes the mic back when it's visible again. Every chunk now carries its recorder's id and wall-clock start (`recorderId`, `recorderStartedAt` query params on the chunk upload, also kept for chunks stashed offline), so the server can place each recorder restart on the session clock instead of guessing from upload times. Also: the session-replay plugin published its start time before it loaded rrweb and waited for an idle moment, so user-test audio played late by that delay; the start is now the first recorded event (from #457). Sizes vs 1.10.0, minified gzip: `lazy user-test` +847 B (.js) and +903 B (.cjs), budget raised to 23,000 and 24,200 with Will's OK, `plugins/user-test` +5 B and +7 B, `plugins/session-replay`, `replay` and `replay/react` -10 to -12 B, every other entry unchanged. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 13 ms | 288 ms | 0 ms | 109 ms | 5/5 |
| snapshot | 4 ms | 278 ms | 0 ms | | 5/5 |
| ask | 4 ms | 277 ms | 0 ms | | 5/5 |
| resume | 9 ms | 283 ms | 0 ms | 108 ms | 5/5 |

## 1.10.0

Minor: a new entry, `@usero/sdk/plugins/survey`, exporting `survey()` and `ask(id)`. Add `survey()` to the widget's plugins and call `ask('your-survey-id')` when you want to ask; the survey's question shows as a popup in the widget's shadow root, once per person, with up to four one-tap answers and an optional text box. The tap is saved at once as a complete response (keepalive, one retry) and typed text updates that same response, linked to the session replay moment when one is recording. The card stays clear of the on-screen keyboard, safe areas, the page's own bottom bars, the widget's tab and panel, and pinch zoom, and scrolls inside itself when space is short; it is placed by visualViewport, resize and scroll events with a 1 s fallback that sleeps in hidden tabs. A survey that is off or cannot show is fetched once per page load. The entry is the gate only, 451 B (.js) and 497 B (.cjs) minified gzip, and the popup is a lazy chunk of 2,595 B (.js) and 2,615 B (.cjs), budgeted at 2.6 KB with Will's OK. Also a fix: the default gradient launcher and Send button painted nothing on Safari 16.4 to 17, which supports relative colours but not the arithmetic in the `@supports` test; the test now carries that arithmetic. That shrinks `vanilla` by 5 B (.js) and 6 B (.cjs), `react` by 6 B and 6 B, and `usero.iife.js` by 4 B. Every other entry is unchanged. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 13 ms | 290 ms | 0 ms | 109 ms | 5/5 |
| snapshot | 4 ms | 278 ms | 0 ms | | 5/5 |
| ask | 4 ms | 278 ms | 0 ms | | 5/5 |
| resume | 9 ms | 280 ms | 0 ms | 108 ms | 5/5 |

## 1.9.3

Patch. The sent state no longer animates. After a successful send the check mark used to draw itself in over 350 ms after a 100 ms delay, so the confirmation landed about 450 ms after the POST returned and the widget felt slow (reported from a phone). The check is now shown fully on the first frame that shows the sent state. The 2 s hold before auto-close and the panel's open and close slide are unchanged. Dropping the `fb-draw` keyframes and the SVG `pathLength` shrinks `vanilla` by 58 B (.js) and 59 B (.cjs), `react` by 56 B and 59 B, and `usero.iife.js` by 58 B, minified gzip. Every other entry is unchanged. The submit path is unchanged. `npm run perf` was not run for this entry: the sandbox that made the change is musl-based and cannot launch Playwright's Chromium.

## 1.9.2

Patch. User test recorder fixes from a real phone test on bad reception. Retry after a failed save now works: the finish flow resets so Retry runs again, and finalising retries on its own and again when the connection comes back. Finish is now a confirm card, so a recording can't keep running by accident. A start dialog stays up while the mic connects, with a large connecting state, then a "you're live" state with a Start button once the mic is live. "Can't hear you" only fires when the mic is dead, not in quiet moments, and fits on a phone screen. The recorder bar stays clear of the host page's fixed and sticky buttons. A card shows the current task, and task completions are sent to the server. After 5 minutes idle the recorder nudges the tester and after 15 minutes it finishes on its own; talking counts as activity. The widget's side tab is hidden while a test runs. The user-test plugin now loads its recorder only when a test link or a resume is active, so on pages with no test the `plugins/user-test` entry drops from about 19.6 KB to 1.3 KB gzipped (19,581 B to 1,294 B for .js, 20,426 B to 1,460 B for .cjs). The recorder is a lazy chunk of 22,073 B (.js) and 23,206 B (.cjs), budgeted at 22,120 and 23,250. Every other entry is unchanged. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 15 ms | 289 ms | 0 ms | 119 ms | 5/5 |
| snapshot | 5 ms | 281 ms | 0 ms | | 5/5 |
| ask | 5 ms | 277 ms | 0 ms | | 5/5 |
| resume | 11 ms | 288 ms | 0 ms | 126 ms | 5/5 |

## 1.9.1

Patch. Two fixes from the round 1 user tests. The default side tab was a blank blue half circle that sat mid-screen, and at 390 px it covered the right end of a signup form's Password field. The tab now shows `launcherIcon` (default 💬, `''` for none) in its visible part, which grows from 25 px to 28 px, slides out to 35 px on hover, and on portrait screens sits lower (`top: max(50%, 100vh - 50vw)`, about 77% down a 390x844 phone) so it clears mid-screen form fields. Desktop and landscape keep it at mid-height. The `'button'` and `'none'` launchers are unchanged. The email checkbox now reads "Share my email so this site's team can reply" instead of "Share my email", so people know why it is there and who gets the address, and it drops `aria-label="Share email"` so screen readers announce the visible text. The email placeholder is now "you@example.com". To stay within budget, four dead CSS declarations were removed (rules always overridden later), the launcher, backdrop and panel share one font rule, and the panel's open transform is one rule. The theme variables builder moved to its own module. Sizes vs 1.9.0, minified gzip: `vanilla` +11 B (.js) and +1 B (.cjs), `react` +6 B and +2 B, `usero.iife.js` +6 B (4 B headroom), every other entry within 1 B. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 15 ms | 304 ms | 0 ms | 124 ms | 5/5 |
| snapshot | 5 ms | 287 ms | 0 ms | | 5/5 |
| ask | 6 ms | 288 ms | 0 ms | | 5/5 |
| resume | 11 ms | 299 ms | 0 ms | 121 ms | 5/5 |

## 1.9.0

Minor. New server-only subpath `@usero/sdk/shopify` for Shopify app developers. `shopifyUninstalled({ shop, payload, key })` goes in the `app/uninstalled` webhook handler and `shopifyRedact({ shop, key })` in the `shop/redact` handler; both POST to `/api/shopify/events` with the `usk_` server key from the Shopify app card, so Usero can email an uninstall report (the shop's last replays, feedback and review) and delete a shop's data when Shopify asks. Only `name`, `plan_name` and `country_code` are read from the webhook payload, trimmed and capped to what the endpoint accepts, so the merchant's email, phone and address never leave the developer's server. Both resolve within 1.5 s and never throw, so the handler still answers Shopify with a 200: they return `{ ok, status?, error? }` and log a `[usero]` warning on a 401, 429, other refusal, timeout or network error, warn once and send nothing when the key is missing, and skip a shop that is not `<handle>.myshopify.com`. `apiUrl` overrides `https://usero.io`. The helpers use only `fetch`, so they run on Node 18+ and Workers. Session replay now also drops Shopify's `session` and `hmac` launch params from recorded page hrefs, next to `id_token` (`shop` and `host` stay, they name the merchant); the server already strips them for older versions. Sizes vs 1.8.3, minified gzip: `shopify` new at 1,219 B (.js) and 1,306 B (.cjs) with budgets of 1,300 and 1,400; `replay`, `replay/react` and `plugins/session-replay` +19 to +22 B; every other entry unchanged. The submit path is unchanged. Includes the 1.8.3 user test finish card fixes.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU), measured on the build that includes 1.8.3.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 13 ms | 290 ms | 0 ms | 103 ms | 5/5 |
| snapshot | 3 ms | 278 ms | 0 ms | | 5/5 |
| ask | 4 ms | 281 ms | 0 ms | | 5/5 |
| resume | 8 ms | 288 ms | 0 ms | 113 ms | 5/5 |

## 1.8.3

Patch. Two fixes in the user test finish card. A test with no reward no longer asks "Where should we send your reward?": the payout block shows only when the server sends a reward, and the server now sends no payment block at all for a qualified session on an unpaid test, so 1.8.2 and older drop the payout too. A held session on an unpaid test still gets the ended-early screen. The tasks row now reads the server's `tasksDone` instead of always saying "All N tasks completed": all done keeps the green row, some done reads "1 of 3 tasks ticked", and none counted reads "3 tasks sent for review", both with a hollow dot and muted text after the verified rows. Sizes vs 1.8.2, minified gzip: `plugins/user-test` -11 B (.js, 19,592 to 19,581) and -9 B (.cjs), every other entry unchanged. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). recordLongTask is up on the 1.8.2 entry because the machine was busy: published 1.8.2 measured 258 ms (live) and 240 ms (resume) back to back on the same machine.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 41 ms | 348 ms | 53 ms | 262 ms | 5/5 |
| snapshot | 8 ms | 302 ms | 0 ms | | 5/5 |
| ask | 9 ms | 303 ms | 0 ms | | 5/5 |
| resume | 23 ms | 328 ms | 0 ms | 256 ms | 5/5 |

## 1.8.2

Patch. Post-test survey in the user test finish card. When a test has a survey question (NPS 0 to 10 by default on new tests, ease 1 to 7 or satisfaction 1 to 5), the finish card asks it above the payout: one tap on a number saves the score, then a "why" box replaces the wrap-up note. A click or tap saves at once, arrow-key moves wait 350 ms, and a pending save is sent on pagehide, so a quick exit keeps the score. The answer carries the survey form id the session started with, so a test owner switching the question mid-session cannot misfile it. The survey never holds up the payout, a failed save shows an inline retry, the scale is a radiogroup with arrow keys, and 0 to 10 wraps to two rows of 44 px targets on touch screens. The finish card also follows OS dark mode now. Tests with the survey off, and older SDK versions, show the end-of-test note as before. Size budgets now measure what customers ship: each file is minified with esbuild in memory, then gzipped (the published dist is unchanged), and `scripts/size-baseline.json` holds sizes in that measure. Sizes vs 1.8.1, minified gzip: `plugins/user-test` +2,464 B (.js, 17,128 to 19,592) and +2,531 B (.cjs), every other entry within 4 B. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 17 ms | 302 ms | 0 ms | 120 ms | 5/5 |
| snapshot | 4 ms | 279 ms | 0 ms | | 5/5 |
| ask | 4 ms | 282 ms | 0 ms | | 5/5 |
| resume | 11 ms | 296 ms | 0 ms | 126 ms | 5/5 |

## 1.8.1

Patch. Session replay no longer records Shopify session tokens. Shopify embedded apps load inside the admin with a session JWT in `?id_token=`, so the page URL a recording captured carried a live token. The replay plugin now removes `id_token` from the page href on rrweb Meta events (live recordings and the post-submit snapshot) and from url-change events; every other query parameter and the hash are kept. The server strips it from stored feedback page URLs and replay start URLs too, so older SDK versions are covered there. Sizes vs 1.8.0: `replay`, `replay/react` and `plugins/session-replay` +136 to +139 B gz, every other entry unchanged. The submit path is unchanged.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU).

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 10 ms | 288 ms | 0 ms | 77 ms | 5/5 |
| snapshot | 2 ms | 273 ms | 0 ms | | 5/5 |
| ask | 3 ms | 277 ms | 0 ms | | 5/5 |
| resume | 6 ms | 284 ms | 0 ms | 77 ms | 5/5 |

## 1.8.0

Minor. Session replay for script-tag installs. A round 1 tester sent feedback through a script-tag install and then found no replay: the unpkg bundle had no replay code, so there was no way to turn it on without a bundler. The script-tag build now exposes `Usero.sessionReplay()`, the same name and options as `sessionReplay()` from `@usero/sdk/replay`, so the install snippet is `Usero.initUseroFeedbackWidget({ clientId, plugins: [Usero.sessionReplay()] })`. The bundle still carries no replay code. `Usero.sessionReplay()` is a small loader: when the widget starts, it imports this exact version's ESM replay build from `https://unpkg.com/@usero/sdk@1.8.0/dist/replay.js`, and that build fetches rrweb only once a recording begins, as it does for npm installs. Pages that leave `plugins` out never fetch either, and existing installs record nothing new. The project's Recording setting (Always, Ask first, Never) still decides what is recorded. Sizes vs 1.7.4: `usero.iife.js` +255 B gz (10,685 to 10,940; budget raised from 10,750 to 10,950), every other entry unchanged. The npm builds do not include the loader; it lives in a script-tag-only entry (`src/iife.ts`). The WordPress plugin vendors a separate build without it (`dist-wp/`), because WordPress.org bans remote scripts, so the plugin has no session replay and its readme says so.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). The submit path is unchanged.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 13 ms | 294 ms | 0 ms | 107 ms | 5/5 |
| snapshot | 4 ms | 279 ms | 0 ms | | 5/5 |
| ask | 3 ms | 273 ms | 0 ms | | 5/5 |
| resume | 9 ms | 286 ms | 0 ms | 109 ms | 5/5 |

## 1.7.4

Patch. Three widget fixes from the round 1 paid user tests. **Send stays in view:** one tester said "the send feedback button goes down like it's hiding inside the model" once the email field showed. The panel scrolled as one block at 60vh, so on a laptop-height window Send slid below its bottom edge. The header and the Send row are now pinned and only the fields between them scroll, with a divider above Send to match the header's. The desktop panel can also grow to 80vh (was 60vh), and ticking Share my email moves focus into the email field. **A clear sent state:** another tester could not tell whether his feedback had gone, because "Thank you!" was a 12 px pill in the header and the form stayed put. The form is now replaced by "Thanks, it's sent" at 18 px under a check mark in the button colours (the check draws in, no motion with reduced motion on), screen readers hear it, and the panel closes itself after 2 seconds. If the session replay Ask first prompt is up, the widget waits for that answer before closing. Errors moved from the header pill to a line above Send. **Screenshot previews on your own site:** a tester added a screenshot and saw no preview. The upload returns a path relative to the Usero API (`/api/screenshots/...`) and the thumbnail resolved it against the host page, so it only worked on usero.io itself. The widget now resolves it against `baseUrl`. The wire format is unchanged. Headless users who show their own previews should do the same (see the README). Sizes vs 1.7.3: `vanilla` +74 B gz (.js) and +71 B (.cjs), `react` +146 B and +151 B, `usero.iife.js` +299 B, after cutting about 270 B elsewhere (comments that survived into the unminified bundles, two dead hover rules, and the test-only `__identityTest__` export, which moved to the test build). `headless` -269 B, `replay` -65 B, `user-test` unchanged. The `vanilla`, `react` and IIFE budgets went up by 100, 200 and 250 B to fit.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). The submit path is unchanged; clickToSuccess now times the sent state appearing.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 17 ms | 295 ms | 0 ms | 135 ms | 5/5 |
| snapshot | 5 ms | 280 ms | 0 ms | | 5/5 |
| ask | 4 ms | 277 ms | 0 ms | | 5/5 |
| resume | 10 ms | 284 ms | 0 ms | 123 ms | 5/5 |

## 1.7.3

Patch. The user-test recorder's "ended early" screen now gives the real reason a session was held. A session under half the test's minimum length is held for the researcher to review rather than paid automatically, but the screen told testers their tasks weren't finished and that there was no reward. Tasks never gate payment, and the researcher can still pay a held session. The screen now renders the copy the server sends in `payment.exit`: for a short session, "This session was a bit short" with the test's minimum ("This test needs about 15 minutes"), Resume as the main action, and "End here and send it for review", which says the researcher will look over the session without promising or ruling out payment. A session with no audio gets a "We couldn't hear you" version that points at the mic. Older servers that send no copy get a generic short-session version. The per-task progress list is gone from this screen, since tasks were never the reason. `plugins/user-test` grows by 90 B gz (.js) and 88 B gz (.cjs). Every other entry is the same size. No change to submit or uploads; the finalise response gains an optional `exit` copy block, and `tasksDone` is no longer read.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). This release does not change `vanilla` or `replay`, which the perf harness loads.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 18 ms | 295 ms | 0 ms | 124 ms | 5/5 |
| snapshot | 4 ms | 277 ms | 0 ms | | 5/5 |
| ask | 5 ms | 280 ms | 0 ms | | 5/5 |
| resume | 10 ms | 286 ms | 0 ms | 130 ms | 5/5 |

## 1.7.2

Patch. The user-test recorder no longer shows "Can't hear you, tap to recheck" on Safari while the voice is recording fine. A paid tester on Safari 26 saw it for his whole session while his transcript came through clean. Recording starts on page load, so the silence monitor's `AudioContext` started suspended with no user gesture, and WebKit also skips an analyser that is not connected to the output, so the monitor read all zeros. The monitor now routes the analyser through a muted gain node to the output (still silent, no echo), calls `resume()` at start and again on the first tap or key press, and never reports silence unless the context is running. `plugins/user-test` grows by 197 B gz (.js) and 200 B gz (.cjs). Every other entry is the same size. No change to submit, uploads or the wire format.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). This release does not change `vanilla` or `replay`, which the perf harness loads. The first run measured resume recordLongTask at 142 ms against its 140 ms budget with the machine under load; the rerun below passed.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 18 ms | 302 ms | 0 ms | 135 ms | 5/5 |
| snapshot | 5 ms | 280 ms | 0 ms | | 5/5 |
| ask | 5 ms | 282 ms | 0 ms | | 5/5 |
| resume | 13 ms | 293 ms | 0 ms | 138 ms | 5/5 |

## 1.7.1

Patch. The user-test recorder now makes it obvious that a test is recording, and a stray tap can no longer end one. In round 1, 4 of 6 paid testers could not tell they were being recorded and started backup Loom or Zoom recordings, and one test ended 35 seconds in from a tap on Finish beside the Tasks button. **Recording pill on start:** when the mic goes live on a fresh start, a "Recording your screen and voice" pill with the pulsing red dot shows above the bar for 6 seconds (the fresh-start sibling of "Recording resumed", which is unchanged). It only shows when the mic is live; a blocked mic keeps its "Mic blocked, tap to retry" chip. **Red live chip:** the bar's "Recording" chip is tinted red for the whole test instead of neutral grey. Muted, connecting and mic-failed chips look the same as before. **Finish asks to confirm:** while recording, tapping Finish opens a small "Finish the test?" confirm just above the bar, with Keep going and a red Finish. It is part of the SDK's own UI, never `window.confirm`, so it matches the bar and never blocks the page being tested. Keep going has focus by default, and Keep going, Escape or a tap anywhere outside closes it while recording carries on. Only the red Finish ends the test. It is `role="alertdialog"` labelled by its question, focus moves into it on open, Tab swaps between the two buttons, and focus returns to the bar's Finish on close. Retry after a failed save is still one tap with no confirm. **Smaller bundle:** the recorder bar's stylesheet is now minified at build time, like the widget's, so `plugins/user-test` shrinks by 1210 B gz (.js) and 1212 B gz (.cjs) with all of the above included. Every other entry is byte-for-byte the same size. No change to submit, uploads or the wire format.

`npm run perf` medians (5 runs, 250 ms latency, 4x CPU). This release does not change `vanilla` or `replay`, which the perf harness loads; clickToSuccess was over its 400 ms budget on this machine on every scenario, with a CORS preflight before the POST on every run.

| Scenario | clickToPost | clickToSuccess | longTaskToSuccess | recordLongTask | linked |
| --- | --- | --- | --- | --- | --- |
| live | 11 ms | 436 ms | 0 ms | 82 ms | 5/5 |
| snapshot | 3 ms | 442 ms | 0 ms | | 5/5 |
| ask | 4 ms | 436 ms | 0 ms | | 5/5 |
| resume | 7 ms | 447 ms | 0 ms | 84 ms | 5/5 |

## 1.7.0

Minor. Five new options, all from customer requests, none of them on the submit path and none changing the wire format. **Custom CSS:** the five `theme` colours are now CSS variables on the widget's host element (`--usero-primary`, `--usero-background`, `--usero-text`, `--usero-border`, `--usero-shadow`), so a rule such as `[data-usero-widget] { --usero-background: #0b0b0d; }` in your own stylesheet overrides them without `!important`. The stable pieces carry `part` names you can style with `[data-usero-widget]::part(submit)`: `launcher`, `backdrop`, `panel`, `header`, `title`, `message`, `close`, `form`, `rating`, `rating-option`, `rating-option-selected`, `textarea`, `char-count`, `screenshot`, `email-toggle`, `email` and `submit` (typed as `WidgetPart`). The new `customCss` option (vanilla, script tag and React prop) adds your CSS as the last stylesheet inside the shadow root, set as text so it cannot inject markup, and updating it to an empty value removes it. Parts and variables are the stable contract; the internal `.fb-*` class names may change in any release. To make this work, every themed colour moved from inline `style` attributes into the stylesheet. Output with no customisation looks the same, except that the panel shadow now uses `theme.shadow`, which the widget used to ignore. **`submitLabel`:** sets the text on the submit button (default `'Send Feedback 🚀'`), HTML-escaped and hot-swappable. The button no longer has `aria-label="Submit"`, so screen readers announce the visible text. **`theme.buttonStyle`:** `'gradient'` (default, unchanged) or `'flat'`, which fills the launcher and submit button with `primary` alone and picks near-black or white text from the colour's brightness. Some brand colours turned muddy in the derived gradient. **Rating colours:** the selected rating's border and glow and the rating buttons' keyboard focus ring now follow `theme.primary` (or `--usero-primary`) instead of a fixed blue. **`boardUrl(options)`:** a new exported function that builds a link to your Usero public board with custom field answers and the email already filled in, for example `boardUrl({ board: 'acme', fields: { Plan: 'Pro' }, email })` returns `https://usero.io/b/acme/submit?field.Plan=Pro&email=...`. Empty values are skipped, `path: 'home'` links to the board instead of the form, and `baseUrl` sets a custom domain. It makes no network calls. It lives on its own subpath, `import { boardUrl } from '@usero/sdk/board'`, so the widget bundles do not carry it. The script-tag build has no `boardUrl`; build the same link with `URLSearchParams` (see the README). New types: `WidgetPart` and `WidgetButtonStyle`, plus `BoardUrlOptions` and `BoardUrlFieldValue` from `@usero/sdk/board`. The widget stylesheet is now minified at build time, which keeps the base bundles inside their size budgets with all of the above.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API):

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 12 ms | 291 ms | 5 of 5 (in the POST) | 86 ms | |
| snapshot | 3 ms | 279 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 3 ms | 277 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 8 ms | 285 ms | 5 of 5 (in the POST, same session) | 98 ms | 0 ms |

## 1.6.5

Patch. A failed send while the page hides or closes no longer logs `chunk N dropped after 1 attempts` as an error. That send gets one try and the upload lane retries it for as long as the page lives, so it was a false alarm in any error tracker that captures console errors. It now logs a warning with the failure reason, and only exhausted retries log an error, also with the reason. No change to submit, the upload path or the wire format.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API):

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 16 ms | 293 ms | 5 of 5 (in the POST) | 122 ms | |
| snapshot | 4 ms | 278 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 4 ms | 278 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 9 ms | 284 ms | 5 of 5 (in the POST, same session) | 111 ms | 0 ms |

## 1.6.4

Patch. New `launcherIcon` option for the `'button'` launcher. It sets the emoji or short text shown before the label, so a "Report a bug" button can lead with 🐛 instead of 💬. The default stays 💬, and an empty string (`launcherIcon: ''`) shows the label alone. The icon is HTML-escaped, stays out of the button's accessible name (it sits in an `aria-hidden` span, as the 💬 always has), and is ignored by the `'tab'` and `'none'` launchers. It hot-swaps through `update()` and the React prop like `launcherLabel`, with no remount. No change to submit, replay or the wire format.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API). The machine was under heavy load from other runs (load average about 36), which pushes the record-start long tasks over budget. Published 1.6.3, measured straight after on the same machine with `--sdk`, read live 34 / 337 / 219 ms and resume 27 / 327 / 206 ms, so this release adds nothing measurable:

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 28 ms | 323 ms | 5 of 5 (in the POST) | 195 ms | |
| snapshot | 9 ms | 298 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 10 ms | 303 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 28 ms | 340 ms | 5 of 5 (in the POST, same session) | 234 ms | 0 ms |

## 1.6.3

Patch. Opening the panel now warms the exact lookup the submit runs first. The warm-up ping becomes `GET /api/ping?clientId=<your clientId>`, so the server primes the indexed `Client` lookup by `clientId` instead of reading an arbitrary row, and the first submit after a cold start skips that cold query. The ping carries only the site's public `clientId`, nothing about the person, and stays a simple `GET` with no body, so there is still no CORS preflight. The response says which warm-up ran (`warmed: "client"` or `"generic"`) and never whether the client exists. Older SDKs that send no `clientId` keep the generic warm-up. No API change.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API):

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 11 ms | 300 ms | 5 of 5 (in the POST) | 103 ms | |
| snapshot | 3 ms | 283 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 3 ms | 288 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 7 ms | 296 ms | 5 of 5 (in the POST, same session) | 91 ms | 0 ms |

## 1.6.2

Patch. A user test now keeps its audio through a tab switch or an app switch. Before 1.6.2, hiding the test tab stopped the microphone recorder and nothing restarted it when the participant came back, so every word after the first tab switch was lost while the pill still read "Recording". In a real Chromium run against 1.6.1 with a fake microphone, no audio chunk arrived after the hide. Now hiding the tab only sends what is buffered and the recorder keeps going, so chunks keep arriving while the tab is in the background. When the participant comes back, nothing runs unless the microphone has stopped: if the browser ended or muted the track, or stopped the recorder (iOS does this in the background), the plugin asks for the mic again, which reuses the granted permission without a prompt where the browser allows it, and carries on in the same session with the next chunk index, so the server joins the new recorder leg as it already does after a reload. The pill reads "Connecting mic" during that restart, "Recording resumed" shows once it is live, and a participant who had muted stays muted. If the restart fails, the pill now says so: "Mic blocked, tap to retry" when permission was refused, or the new "Mic stopped, tap to resume" when the device would not start (in use elsewhere, or aborted), and tapping it tries again. Before, a re-acquire that failed (also from the Bluetooth flap watcher) left the pill on "Recording". The silent-mic pill is shorter to match the others: "Can't hear you, tap to recheck" (was "We can't hear you, tap to recheck"). A track that is muted only for a moment when the tab comes back (iOS reports this at `visibilitychange`) gets up to 1 s to unmute before any restart, so there is no restart and no toast on an ordinary return. A page restored from the back-forward cache restarts the mic the same way, except that a mic that was blocked or not found stays on its pill until tapped instead of prompting again, and time spent muted after the restore is counted as muted. A full page load mid-test is unchanged: it resumes the same session and asks for the mic, with the blocked pill if that is refused. The audio chunk that races a page unload or a hide is now sent by `sendBeacon` as `text/plain`. Before, it went as `audio/webm`, which needs a CORS preflight, and a credentialed beacon fails that preflight against Usero's `Access-Control-Allow-Headers: *`, so the chunk was dropped even though `sendBeacon` returned true. The server stores chunks as `audio/webm` whatever the request type, so no server change is needed. When a page snapshot will not come, the widget now tells Usero straight away. Declining the Ask first prompt (or pressing Escape), letting it time out, or a capture or upload that fails each send one small `keepalive` request to `/api/replay-sessions/no-snapshot` with the reason (`declined`, `timeout` or `failed`), authorised by the same `replayLinkToken` that links a snapshot. It carries nothing about the page, and it is `text/plain`, so there is no preflight. The feedback page then says "No page snapshot attached" at once, with "The person chose not to include one." for a decline, instead of "Page snapshot still uploading" for 2 minutes. A snapshot whose session was created and linked but whose upload then failed is unlinked by the server, so the page shows that message instead of an empty player. Feedback from older widgets keeps the 2-minute wait, and an older usero.io server answers the request with a 404 that changes nothing. No API change.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API). The no-snapshot signal runs after the success state, off the submit path:

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 6 ms | 342 ms | 5 of 5 (in the POST) | 84 ms | |
| snapshot | 1 ms | 311 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 1 ms | 323 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 4 ms | 351 ms | 5 of 5 (in the POST, same session) | 84 ms | 0 ms |

## 1.6.1

Patch. A session replay now keeps going through an app switch or a tab switch. Before 1.6.1, hiding the page (another app, another tab) ended the recording for good, so on mobile the rest of the visit went unrecorded and feedback sent after coming back fell back to a page snapshot. In production on Android Chrome, every lost replay link had a recording that went quiet 1 to 17 minutes before the submit. Now hiding the page sends what is buffered on keepalive requests and pauses the 3 s periodic upload. rrweb keeps recording. When the person comes back, the same session carries on with no restart and no new full snapshot, `npm run perf` measures no long task on return, and feedback sent after that links to the same recording. A page stopped into the back-forward cache does the same and carries on when restored. Only a real unload (`pagehide` without `persisted`) ends the session from the browser. If the person never comes back, Usero closes the session once it has been quiet for 3 minutes (the check runs every 5), with `endedAt` set to its last chunk. A chunk that arrives after that reopens it. User-test recordings keep the old rule: closed means closed. While hidden, events still upload once a batch fills (`chunkMaxEvents` / `chunkMaxBytes`), so a busy background tab sends a few large chunks instead of one every 3 s (33 uploads down to 3 over 90 s hidden, on a page changing 10 times a second). Coming back sends what is held and restarts the 3 s upload. The recording now carries `usero:hidden` and `usero:visible` rrweb custom events, once per change, with `{ reason: 'visibility' }` or `{ reason: 'bfcache' }`, which mark the time away even when the page kept changing in the background. Recording is also lighter to start: rrweb's `record()` waits for an idle callback, and the plugin no longer forces a second full snapshot right after it, on every widget mount, or on every panel open. rrweb already records the widget's shadow root, and `npm run perf` now checks that in Chromium. On a 4,000-node page at 4x CPU, the longest task at record start drops from about 1.5 full snapshots' worth to one (medians 75 to 101 ms across reruns). A full page load on the same site, such as following a normal link, still starts a new session; only client-side route changes stay in one. No API or wire-format change. Needs the matching usero.io server once a hidden tab has sent nothing for more than 5 minutes: an older server closes the quiet session and refuses its chunks when the tab returns, which stops the recording as before.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API). The new resume mode emulates an app switch (hidden, frozen 2 s, visible, 2 s idle) before the submit:

| Mode | Click to feedback sent | Click to success | Replay linked | Longest task at record start | Longest task on return |
| --- | --- | --- | --- | --- | --- |
| live recording | 11 ms | 288 ms | 5 of 5 (in the POST) | 88 ms | |
| snapshot | 3 ms | 280 ms | 5 of 5 (at snapshot create) | | |
| ask (Include) | 3 ms | 278 ms | 5 of 5 (at snapshot create) | | |
| resume after app switch | 8 ms | 285 ms | 5 of 5 (in the POST, same session) | 87 ms | 0 ms |

A widget mounted after recording started, its open panel and a shadow root attached before its host joined the DOM all appear in the replay, with one full snapshot.

## 1.6.0

Minor. Feedback now sends the moment someone clicks Send, and session replay no longer loses chunks on a slow network. In 1.5.0, when no recording was live, the widget captured and uploaded a page snapshot before sending the feedback, with a 1.5 s budget, so on slow connections people waited up to 1.5 s longer and the snapshot often missed its link. Now nothing is requested or captured before the feedback POST, in any recording mode. The snapshot is taken after the thank-you message has painted, with the widget and the Ask first prompt left out of it. Its session is created with the returned feedback id and a one-time `replayLinkToken` from the feedback response, so Usero links it however long the upload takes, and a public feedback id alone can't attach a snapshot to someone else's feedback. In Ask first mode the prompt now appears after the feedback has sent, and its wording changed to match: `RECORDING_CONSENT_COPY.question` is now "Thanks, it's sent! Want to include a snapshot of this page too?" (same shape, same Include and Don't include labels; update any copy of the old sentence you show elsewhere). Declining still captures nothing. rrweb is preloaded when the feedback panel opens, unless Recording is Never. Plugin authors get a new optional `afterFeedbackSubmit(ctx, { submission, feedbackId, replayLinkToken })` hook for slow work: it runs once the POST is on the wire, is never awaited, and `feedbackId` and `replayLinkToken` resolve with the created id and link token, or `null`. Keep `onFeedbackSubmit` synchronous. On the replay side, the upload queue used to hold three chunks and silently drop the rest while a slow request was in flight, which lost 9 to 26 chunks per session on some Android devices. Waiting chunks now merge into larger ones and upload one at a time, waiting events are capped at about 4 MB of memory, and anything still lost (retries used up, a rejected chunk, the memory cap) is counted and reported so the replay shows a gap. Chunk uploads, the snapshot's included, are now `POST` instead of `PUT`, with a `text/plain` body and their metadata in the query string, so there is no CORS preflight per chunk, and small chunks use `keepalive` while they fit the browser's 64 KB in-flight budget. Retries back off up to 30 s and `chunkMaxAttempts` now defaults to 8 (was 5), so a chunk rides out about 90 s offline. When the page is hidden or closed, everything still queued goes out inside the handler instead of waiting behind the in-flight request, each waiting chunk as its own request, so a long backlog never turns into one oversized upload and a snapshot keeps its own chunk. The server now accepts late chunks for 5 minutes after a session ends (was 60 s), longer than the retry backoff, so a chunk retried after a tab hide no longer stops the session. The finalise beacon is now `text/plain`, because Chrome refused the cross-origin JSON beacon and sessions on customer sites were never marked ended. Needs the matching usero.io server, which still accepts 1.5.0 and older widgets unchanged; an older server returns no link token, so the widget skips the snapshot rather than upload one that can't be linked.

`npm run perf` medians, 5 runs per mode (250 ms latency, 4x CPU, Playwright Chromium, mock API):

| Mode | Click to feedback sent | Click to success | Replay linked |
| --- | --- | --- | --- |
| live recording | 13 ms | 287 ms | 5 of 5 (in the POST) |
| snapshot | 4 ms | 277 ms | 5 of 5 (at snapshot create) |
| ask (Include) | 4 ms | 277 ms | 5 of 5 (at snapshot create) |

## 1.5.0

Minor. New `recording` option on `sessionReplay()` with three modes: `'always'`, `'ask'` and `'never'`. Without it, the widget reads the mode from the project's Recording setting in Usero (Settings, Session replay) on each page load, so you can change it without shipping code, and it falls back to `'always'` if that fetch fails. **Always** is the default and records in the background as before. If no recording is running when someone sends feedback, the widget now attaches a page snapshot (one masked frame of the page) so the feedback still shows what they saw. **Ask first** records nothing in the background. When someone sends feedback, the widget asks "Include a snapshot of this page so we can see what you saw?" with Include and Don't include buttons. Nothing is captured before they answer, and a decline, Escape or 15 seconds with no answer means nothing is captured at all. The feedback sends either way. **Never** records nothing and never loads rrweb. The server enforces the project setting on every write, so a cached or pinned widget cannot store more than the setting allows. The prompt wording is exported as `RECORDING_CONSENT_COPY` and the mode type as `RecordingMode`. No change for existing integrations on the default mode, apart from the new submit-time snapshot.

## 1.4.2

Patch. Fixes the replay offset recorded for human user tests. replayOffsetMs was captured at plugin init, before the mic prompt, so audio and replay drifted by however long the participant took to allow the microphone, and a mid-test navigation re-anchored it to the post-nav replay leg. The recorder now pins audioStartedAt at the first successful MediaRecorder start and replayStartedAt from the first replay leg, persists both across a resume, and computes the offset at finalise. No API or wire-format change.

## 1.4.1

Patch. Fixes three stacked audio-loss bugs in human user tests that together reduced a 94s session to 39s of transcribed audio. The trailing chunk racing page unload now goes through navigator.sendBeacon with a keepalive-fetch fallback instead of a size-gated fetch the unload cancelled, and the default timeslice drops from 10s to 5s so the trailing chunk fits the beacon body cap. The mic watcher re-acquires the stream through the existing teardown plus startRecording path, debounced 3s against flap storms, when the track ends or mutes or the device list changes, so a Bluetooth profile flap no longer ships healthy-looking silence. Server side (feedback repo, same release train), the concat step splits chunks into recorder legs at each EBML header and re-encodes per leg before joining, so post-resume legs no longer collapse onto timestamp zero and drop the pre-nav leg. No API or wire-format change.

## 1.4.0

Minor. Two new opt-in privacy options, both default `false` with zero behaviour change for existing integrations. `disablePageContext` stops the widget capturing `pageUrl` / `pageTitle` / `referrer` on submit, for embeds where `document.title` or the URL can carry sensitive info (e.g. a desktop app shell whose title holds a connection name or file path). Available on the vanilla widget, the React widget, and the headless controller (`createUseroFeedback` / `useUseroFeedback`). `hideTrigger` hides the widget's default edge tab so a host app can supply its own trigger UI and open the widget programmatically instead: the vanilla handle already exposed `open()`/`close()`, and the React `UseroFeedbackWidget` component now forwards a ref exposing `open`/`close`/`identify`/`whenReady` for the same purpose. `FeedbackSubmission.pageUrl` / `.pageTitle` are now typed optional (was `string`, is now `string | undefined`) to match the server contract, which already treated them as optional. No wire-format change for anyone not setting the new flags.

## 1.3.6

Patch. Follow-up to 1.3.5, which kept the typed text but still let the panel disappear. When a host app remounts the widget mid-typing (a React re-render remounting the wrapper), the panel now comes back open on the restored draft instead of collapsing to the closed launcher, which is what "modal just closes sometimes and I lose the text in it" looks like from the outside even when the text is safe in memory. A panel the user closed themselves stays closed, and an empty form still has no draft to restore. No API or wire-format change.

## 1.3.5

Patch. The widget no longer loses in-progress feedback when the panel closes before submit. Previously, opening the panel reset every form field, so an accidental close (a stray Escape, a backdrop tap, or the host app re-rendering and remounting the widget) permanently wiped whatever the user had typed. Reported verbatim: "Modal just closes sometimes and I lose the text in it." Drafts (rating, comment, screenshots, share-email choice) now persist in memory per clientId across close/reopen and across destroy/re-init within the same page load, and clear after a successful submit so the next session starts fresh. No API or wire-format change.

## 1.3.4

Patch. Session replay no longer crashes on rrweb's emit path. An `errorHandler` is now passed to `record()`, so a throw inside a single event emit is logged and swallowed instead of aborting the whole recording. This guards the known case where the adoptedStyleSheets observer fires an incremental snapshot before the first FullSnapshot exists, making rrweb's checkout branch read `lastFullSnapshotEvent.timestamp` on `undefined` (TypeError: Cannot read properties of undefined). Backwards compatible: no API or wire-format change, the emitted event stream is unchanged, existing consumers need no changes.

## 1.3.3

Patch. Session replay never drops the FullSnapshot chunk. The playback anchor (rrweb type-2) is now exempt from both the upload-queue saturation buffer-clear and the 4MB hard cap, so heavy-DOM sessions no longer produce unplayable "Meta + incrementals, no snapshot" recordings. If an oversized snapshot upload still fails after retries, the loss is recorded as a viewer gap marker (`droppedSinceLastUpload`) instead of vanishing silently. Backwards compatible: no API or wire-format change, existing consumers need no changes.

## 1.3.2

Patch. Session replay now scopes recordings to the configured `environment`, matching the value already used for feedback submissions. In widget and headless installs the host's `environment` flows through the shared plugin runtime onto each plugin's context, and the session-replay plugin forwards it to the create-session POST. In standalone mode `sessionReplay()` accepts a new optional `environment` option (the standalone value takes precedence over a widget-provided one). When the environment is unset the field is omitted from the POST body to `/api/replay-sessions`, so the server treats it as default/prod. Backwards compatible: the new option and context field are optional and existing consumers need no changes.

## 1.3.1

Patch. Session replay now captures `document.referrer` (where the visitor came from) when creating a session, mirroring the feedback flow which already records the referrer. `createSession()` in the replay core reads `document.referrer` (guarded for non-browser environments and skipped when empty) and includes it as `referrer` in the POST body to `/api/replay-sessions`. Backwards compatible: the field is optional and existing consumers need no changes.

## 1.3.0

Minor. New headless core for consumers who want to build their own feedback UI on the widget's logic. `createUseroFeedback(options)` from the new `@usero/sdk/headless` subpath returns a controller with `submit` (validates, captures page context, runs the plugin pipeline, POSTs; resolves `{ success: false, error }` instead of throwing), `uploadScreenshot`, `identify` (deduped, `null` rotates the anonymousId on logout), `whenReady` (settles after every plugin `onInit`), `notifyShadowMount` (re-snapshot signal for custom UIs rendered inside a ShadowRoot), and `destroy`. There is deliberately no `open`/`close`/`isOpen`: UI state belongs to the consumer. Because the plugin pipeline runs on every `submit()`, passing `sessionReplay()` into `plugins` links custom-UI submissions to the running recording (sessionReplayId plus replayOffsetMs) exactly as the widget does. React consumers get `useUseroFeedback(options)` from `@usero/sdk/headless/react` (SSR-safe, StrictMode-safe, destroys on unmount, reactive `user` option). All payload, response, user, and plugin types are exported so an integration can be fully typed. Internally the widget's identity resolution, plugin runtime, and submit pipeline moved to a shared `core.ts` consumed by both `@usero/sdk` and the headless entry; widget behaviour is unchanged and the full existing test suite passes as-is. The headless entry ships no widget CSS, no React, and no rrweb (3.2KB gzipped minified); existing base bundles are unaffected.

## 1.2.0

Minor. Session replay gains a standalone, widget-free mode. The new canonical subpath `@usero/sdk/replay` exports the same `sessionReplay()` factory, now dual-mode: pass the instance to the widget's `plugins` array exactly as before, or call `.start()` to record without mounting the widget (no launcher button, no DOM footprint). Standalone mode needs only `clientId`, plus optional `user`/`getUser` for identity (re-resolved at session start and chunk boundaries) and `apiUrl` to override the default https://usero.io host. `.start()` is idempotent and SSR-safe; `.stop()` flushes buffered events and finalises the session, and a later `.start()` begins a new session under the same per-tab sdkSessionId. At most one recording runs per page, coordinated through a globalThis slot, so a widget mounting while a standalone recording is live links its feedback submissions to the running recording (sessionReplayId plus replayOffsetMs) instead of double-recording, and a widget unmount never kills a recording it merely adopted. React consumers get `useSessionReplay(options)` from the new `@usero/sdk/replay/react` subpath, which is StrictMode-safe and page-scoped (recording survives the component unmounting on client-side route changes). The legacy `@usero/sdk/plugins/session-replay` subpath keeps working as a re-export of the same module, so existing consumers need no changes. Base bundles (`@usero/sdk`, `@usero/sdk/react`) are unchanged and rrweb stays a lazy runtime chunk.

## 1.1.15

Patch. No SDK code changes; WordPress listing polish for the now-live wordpress.org/plugins/usero-feedback directory page. readme.txt "Tested up to" bumped 6.5 to 7.0 after a full smoke test on WordPress 7.0 / PHP 8.4 via WordPress Playground (activation, front-end widget injection, admin settings page, zero PHP warnings with WP_DEBUG_LOG on), clearing the directory's "untested with the latest 3 major releases" warning. Also ships the new dark listing banner (committed separately in 14db3ff) to the SVN assets dir. No public API or wire-format changes.

## 1.1.14

Patch. No SDK code changes; this release exists to publish the WordPress plugin to the just-approved wordpress.org directory listing (slug usero-feedback) with correct packaging. The WP.org listing images (icons, banners, screenshots) moved from wordpress/assets/ to wordpress/.wordpress-org/ so they no longer ship inside the install zip, and the SVN deploy workflow now stages a .distignore-cleaned copy of the plugin before handing it to the deploy action, which ignores .distignore when BUILD_DIR is set. The installable plugin shrinks from what would have been roughly 11MB (dev artifacts plus marketing images) to about 130KB of runtime files. No public API or wire-format changes.

## 1.1.13

Patch. Fix a real-user-reported mobile bug: the user-test plugin's floating bar and task panel were completely hidden behind the soft keyboard, so participants could not read their task instructions while typing. The anchor is position fixed, which pins to the layout viewport; the soft keyboard shrinks only the visual viewport, so the open keyboard covered the panel and safe-area-inset-bottom did nothing. The indicator now watches window.visualViewport (resize and scroll, coalesced into one rAF per frame) and writes the keyboard inset into a CSS custom property that lifts the anchor above the keyboard. Keyboard show and hide get a short eased transition; scroll-driven viewport pans track 1:1 with no animation lag. While the keyboard is open the panel also enters a compact state: the bottom margin tightens to 8px (the keyboard covers the home-indicator zone anyway), panel padding shrinks, and the panel max-height is capped against the visual viewport height with a 96px floor so a couple of lines of instructions always stay readable and scrollable. Feature-detected: browsers without visualViewport keep the old behaviour. Listeners are torn down on plugin destroy. Pure inset math is unit tested. Backwards compatible: no public API or wire-format changes.

## 1.1.12

Patch. The user-test plugin's indicator UI now attaches its shadow root with `mode: 'open'` instead of `mode: 'closed'`. Closed shadow roots return null from `host.shadowRoot`, so browser extensions like Vimium cannot walk to the focused inner element and treat keystrokes in the notes textarea as commands (for example `t` opens a new tab). The main vanilla widget already uses open mode; this brings the user-test plugin in line. CSS isolation is identical in open mode, closed mode only adds JS privacy, which is trivially bypassable anyway.

## 1.1.11

Patch. Session replay now records SPA client-side route changes as rrweb `url-change` custom events. The session-replay plugin patches `history.pushState` and `history.replaceState` and listens for `popstate`, emitting a custom event with the new URL whenever the route changes after the initial page load. Previously a recording carried only the Meta href captured at recording start, so any in-app navigation in a single-page app was invisible to the player; recordings now reflect the URL the user was actually on for each part of the session. Backwards compatible: this is additive, the new events sit alongside the existing rrweb stream, and any consumer that does not read `url-change` events is unaffected. No public API or wire-format changes.

## 1.1.10

Patch. User-test recording: add a silent-microphone guard. A dead mic, or a virtual audio input device that macOS sometimes hands Chrome (e.g. "Background Music", a Zoom or Teams virtual mic), delivers digital silence; getUserMedia succeeds and MediaRecorder happily records nothing, so 15 minutes of silence used to reach the researcher with no warning. The plugin now runs a Web Audio AnalyserNode over the live track and computes RMS in dBFS at record start and continuously during recording. The decision is a pure, unit-tested function: a window is treated as silent only when RMS is at or below -60 dBFS (effectively digital zero). That bar is deliberately conservative so a quiet but real voice never trips it: confirmed real speech in our data sits around -36 dB and even a soft talker around -40 to -50 dB, all comfortably above the line. When sustained silence (~1.8s) is detected, the recording pill surfaces a non-blocking warning that reuses the existing "Mic blocked, tap to retry" treatment with new copy ("We can't hear you, tap to recheck"); tapping re-acquires the mic so a participant who switched their input device can recover. Recording, replay, and finalise are never gated on it, and a quiet participant is never stopped. The warning auto-clears the moment real audio returns, and is suppressed while the participant has deliberately muted. The AnalyserNode and AudioContext are torn down on stop and destroy with no lingering nodes. Backwards compatible: no public API or wire-format changes.

## 1.1.9

Patch. Fix a publishing regression in 1.1.8: the published tarball was missing `dist/plugins/user-test.d.ts`, so consumers importing `@usero/sdk/plugins/user-test` got TS7016 "Could not find a declaration file" even though the `.js`/`.cjs` for that subpath shipped fine. Root cause was tsup's shared DTS-emit step silently dropping one entry's declaration in CI while still reporting build success, leaving the exports map pointing at a file that did not exist. No source change was needed (a clean build emits every declaration; typecheck passes), so this is a build-integrity fix rather than a code fix. To stop it recurring, the build now ends with a dependency-free `scripts/verify-dist.mjs` guard that reads the package.json `exports` map and fails the build loudly if any declared entry point, especially a `.d.ts`, is missing or empty in `dist`. A broken artifact can no longer reach npm. Backwards compatible: no public API or wire-format changes.

## 1.1.8

Patch. Recording-lifecycle resilience so a torn-down tab rarely leaves a session stuck un-finalised. (1) Both the user-test and session-replay plugins now finalise on `visibilitychange` -> `hidden`, not just `pagehide`. visibilitychange fires far more reliably than pagehide on mobile, where iOS routinely kills a backgrounded tab without ever firing pagehide. The new handler runs the exact same finalise/flush path as pagehide and is idempotent: user-test reuses its existing `finishFlowRan` + indicatorState short-circuit, and session-replay gates on a shared `stopped` flag, so the manual Finish, pagehide, and visibilitychange triggers can fire in any order or concurrently and only the first does the work (the server is also idempotent on a second finalise). user-test's unload finalise already rode on `fetch(..., { keepalive: true })` and replay's already used `navigator.sendBeacon`, so both survive the tab being torn down. (2) The user-test audio chunk cadence drops from 30s to 10s, so at most ~10s of audio is at risk if the tab dies before a flush, and a session shorter than the old 30s window now reliably emits at least one chunk (previously its single buffered chunk was never flushed and its audio was lost). Tradeoff: roughly 3x the chunk-upload requests per session, an acceptable balance. Backwards compatible: no public API or wire-format changes.

## 1.1.7

Patch. User-test recording pill: stop flashing the "No mic, replay only" failure label to participants who actually granted mic access. The pill used to render before `getUserMedia()` resolved, so granted users briefly saw the terminal failure copy. There is now an explicit "connecting" mic chip state ("Connecting mic", steady amber tint with a gentle breathing icon, distinct from both the live red pulse and the failed state) shown while acquisition is pending, so granted users never see failure copy. The genuinely-failed terminal state is now actionable: it reads "Mic blocked, tap to retry" (or "No mic found, tap to retry" when no device is present), is keyboard-focusable, and re-invokes mic acquisition on click or Enter. Replay keeps recording in every state. Backwards compatible: no public API or wire-format changes.

## 1.1.6

Patch. Feedback widget: stop sending an empty-string `userEmail` when the "share my email" box is checked but no address is typed. We now only attach the email when it is non-empty after trimming, matching the existing comment-trim pattern. Previously the empty string reached the server and tripped its email validation, surfacing as an internal server error to the user. Backwards compatible: no public API or wire-format changes.

## 1.1.5

Patch. User-test plugin: redesign the finished screen for the participant pay flow. When a session completes, the screen now confirms completion with verified checks (tasks, voice recording, screen replay) and captures the payout destination in one tap, defaulting to "Send my $X to <sign-up email>" with a quieter "Use a different email" expander. The destination POSTs to the new `/api/user-test-sessions/:id/payout` endpoint. When a session ends before the tasks are finished, the screen shows a warmer "Looks like you stopped early" state with per-task progress, a primary "Resume where I left off" action, and a graceful non-punishing exit. The finalise response now carries a `payment` summary (qualified, reward, payout email, tasks done/total) so the SDK can pick the right state; older servers that omit it degrade to a neutral "saved" confirmation. Re-skinned to the Usero warm-stone palette. Backwards compatible: no public API or wire-format changes for hosts.

## 1.1.4

Patch. User-test plugin: adopt a server-created session via the `uts` URL param instead of always minting its own. The Usero participant pay flow now creates the UserTestSession on the entry screen (so it carries the tester's email and recording consent from the start) and redirects to the customer site with `&uts=<id>`. When the plugin sees `uts`, it GETs the new `/api/user-test-sessions/:id/adopt` endpoint for the clientId + tasks and records against that existing session, rather than POSTing a fresh one. This prevents the double-session bug (one emailed, one anonymous). Backwards compatible: open tests using the old `?usero_test=<slug>` link with no `uts` still fall back to creating their own session, so older entry pages keep working. A present-but-unresolvable `uts` surfaces the error state rather than silently creating a second anonymous session.

## 1.1.3

Patch. Fix the feedback widget discarding what you typed while a screenshot uploaded. Adding a screenshot triggered a full panel re-render on upload start and finish, which rebuilt the comment textarea, stole focus and the caret, and wiped any text typed during the upload, so it read as the popup resetting itself mid-typing. Upload state now updates surgically (only the pick button label and the preview/error row), leaving the textarea and your in-progress text untouched. As a guard, an in-flight upload or submit can no longer be dismissed by an accidental backdrop tap or a stray Escape; the explicit close button and floating toggle still close it.

## 1.1.2

Patch. Moved cross-cutting identity (sdkSessionId, anonymousId, userId) into the SDK core so every plugin reads one source of truth via the plugin context, instead of each plugin minting its own. The session-replay plugin now reads the per-tab sdkSessionId from the core (reusing its existing `usero:session-replay:sdk-session-id` sessionStorage key, so no id rotation in customer browsers) and publishes its recording start epoch into the core. The user-test plugin now attaches the replay linkage at finalise: it sends the core-owned sdkSessionId (the primary key the server uses to resolve the SessionReplay) and, when replay was active, a replayOffsetMs captured at the moment the test started. Both finalise fields are optional, so older servers tolerate them and a test with no active replay still finalises cleanly. user-test does not import the replay plugin, so rrweb stays out of its bundle.

## 1.1.1

- User-test plugin: fix four reliability bugs surfaced by code review. (1) Notes no longer silently vanish on transient POST failure: each note now tracks `acked` + `serverId`, gets one immediate retry on network errors / 5xx / 408 / 429, and any still-unacked notes are batched into the finalise call via the new `notes: [{atMs, text}]` field (server caps at 200, dedupes by sessionId+atMs+text). (2) Thanks-screen end-note submit no longer freezes the UI when the second finalise call fails or hangs: a 30s timeout via `Promise.race` flips a hung request to error, the textarea and buttons re-enable, and a small inline message reads "Couldn't save your note. Try again?" so the participant can retry. (3) `finishFlow` now guards against re-entry with a `finishFlowRan` flag, so the pagehide handler racing the manual Finish click can't double-flush mute segments or double-drain the upload queue. (4) `showMuteToast` setTimeout ids are stashed on the store and cleared in `onDestroy`, with defensive `isConnected` checks inside the timer callbacks so a teardown mid-fade can't blow up on a detached node. Plus a small cleanup: the second finalise call from the thanks screen no longer resends `mutedSegments` (idempotent server-side, just wasteful), only the late-binding `endNote` plus any newly-unacked notes.

## 1.1.0

- User-test plugin: three new participant-facing surfaces on the floating pill. (1) Mic mute toggle: the existing mic chip becomes a real button with three states (recording, muted, no-mic-ever-granted). Muting disables the audio track on the MediaStream so the single MediaRecorder lifecycle stays intact and the gap becomes verified silence in the output WebM (RMS confirmed 0.0000 on Chrome between two non-zero tone segments at 0.35). Muted segments are tracked as `{startMs, endMs}[]` and sent on finalise so the dashboard scrubber can render amber bars. A one-time helper toast on first-ever mute reassures the participant that screen recording continues; the persistent amber chip is the ongoing reminder. (2) In-flight timestamped notes: a new speech-bubble button on the pill opens a popover anchored above it with a single textarea, Cmd or Ctrl plus Enter to save, ghost Cancel and solid Save. Notes are posted fire-and-forget to `POST /api/user-test-sessions/:id/notes` with `{atMs, text}` and shown as a count on the pill once any exist. (3) End-of-test comment: optional textarea on the thanks card with soft prompt placeholder copy, visually-equal Skip and Send buttons, Cmd or Ctrl plus Enter to send. Empty submissions are not sent. All three pieces live inside the existing closed shadow root, stretch the pill width gracefully on mobile via 38px touch targets, and respect prefers-reduced-motion.

## 0.5.3

- Session replay: close the remaining FullSnapshot chunk-drop window. v0.5.2 flushed the pre-snapshot buffer so the snapshot didn't inherit the previous up-to-3s of incrementals, but the snapshot chunk could still accumulate up to chunkSeconds of POST-snapshot mutations and cross the 4MB gzipped hard cap. v0.5.3 adds an unconditional post-snapshot flush so the snapshot ships in its own chunk. Pre- and post-flush share a single `lastSnapshotFlushAt` rate-limit window (`SNAPSHOT_ISOLATION_MIN_GAP_MS`) so SPA route-change bursts can't trigger a flush storm. Refactored the emit-handler logic into a top-level testable `maybeIsolateSnapshot(store, ctx, event, now)` helper, with unit tests covering the non-snapshot no-op, empty-buffer first-snapshot, populated-buffer pre-flush, rate-limit gating, boundary case, and the >4MB hard-cap drop counter.

## 0.5.2

- Session replay: isolate rrweb FullSnapshot events into their own chunk so the 4MB-gzipped hard cap can't drop the playback anchor. When a FullSnapshot (rrweb event type 2) arrives, the pre-snapshot pending buffer is flushed first so the snapshot lands in a near-empty chunk, dramatically reducing the chance of a combined chunk crossing the cap and taking the anchor (and the following minute of playback) with it. Rate-limited to one isolation flush per 1500ms to prevent flush storms on SPA route-change snapshot bursts.
- Session replay: count the 4MB hard-cap drop in `droppedSinceLastUpload` so the next successful chunk PUT surfaces it via the `X-Usero-Dropped-Before` header. Previously these oversized drops were silent server-side; now the viewer can render a gap marker.

## 0.5.1

- Feedback widget: restore autofocus on the comment textarea. Focuses on panel open and again after the user picks a rating, so they can start typing immediately. Uses `requestAnimationFrame` + `preventScroll` to avoid fighting the open animation.

## 0.4.2

- Session replay: drop the per-event `JSON.stringify(event).length` from the rrweb emit hot path. It was burning CPU on busy SPAs (hundreds of events/sec) and `.length` is UTF-16 unit count, not bytes, so it under-counted non-ASCII by ~2x. Replaced with a cheap per-event-type heuristic (full snapshots ~50KB, incrementals ~256B, everything else ~128B). `chunkMaxBytes` remains an approximate safety net; `chunkMaxEvents` is the primary signal between flushes.
- Session replay: when the in-flight upload queue is saturated and a chunk is dropped, track a counter and surface it on the next successful chunk PUT via the `X-Usero-Dropped-Before` header so the playback viewer can render a gap marker. Reset on success.
- Tests: wire `node --test tests/*.test.mjs` into `npm test`, `prepublishOnly`, and the GitHub Actions publish workflow so regressions block publish. Fix `createSession` test calls to pass `anonymousId` and assert it serializes into the request body.

## 0.4.1

- Session replay: tighten memory-retention defaults so consumers don't have to tune anything. The plugin now passes `checkoutEveryNms: 60_000` to rrweb so the mirror resets every 60s and detached SPA subtrees become GC-eligible. Default flush cadence drops from 10s to 3s and the per-chunk event cap from 5000 to 1000, plus a new `chunkMaxBytes` cap (default ~512 KB pre-gzip) forces a flush on event-heavy pages before the buffer balloons. The in-flight upload queue is capped at 3, and further chunks are dropped with a rate-limited warn rather than stacking event arrays in closures on slow networks. All knobs (`chunkSeconds`, `chunkMaxEvents`, `chunkMaxBytes`, `checkoutEveryMs`) are exposed as `SessionReplayOptions` for advanced tuning. `onDestroy` also nulls out the rrweb `record` reference for cleanliness.

## 0.4.0

- User identity: declarative-first identification with `sendBeacon` durability. The session-replay plugin now persists an `anonymousId` in `localStorage` and includes it when opening a `SessionReplay` row, so anonymous sessions stay stitched across reloads and tabs. `UseroFeedbackWidget` (React) accepts a `user` prop and the vanilla `init()` accepts a `getUser` callback, both of which flow through to replay session creation and are re-sent on identity change. Finalisation on `pagehide` now uses `navigator.sendBeacon` so the last chunk and identity update survive tab close. The imperative `handle.identify()` API is preserved as an escape hatch for non-declarative flows.

## 0.3.4

- Session replay: rewrite plugin to chunked-upload contract. The plugin no longer buffers events and attaches them to the feedback submit; instead it mints an `sdkSessionId` per tab, opens a `SessionReplay` row server-side via `POST /api/replay-sessions` (with bot-gate decision), streams gzipped chunks via `PUT /api/replay-sessions/:id/chunks/:seq`, and finalises on tab unload via `sendBeacon`. Exposes `getCurrentSession()` so the user-test plugin and feedback submit path can attach `sessionReplayId` + `replayOffsetMs` pointers. Sessions that never submit feedback are now captured.

## 0.3.3

- Session replay: capture interactions inside the widget's shadow root. The vanilla widget now dispatches a `usero:shadow-update` `CustomEvent` on `window` when its shadow root is mounted and again whenever the panel opens. The session-replay plugin listens for this signal and calls `record.takeFullSnapshot(true)`, which causes rrweb to walk into the shadow tree and register it with `shadowDomManager`. Without this, the widget host was captured but the shadow-tree mutations (rating click, comment input, submit) were silently dropped from recordings.

## 0.3.1

- Bump `rrweb` from `2.0.0-alpha.4` to `2.0.0-alpha.20` (~3 years of fixes). Resolves `TypeError: e.matches is not a function` thrown from `genAdds` / `processMutations` on customer sites — non-Element nodes were hitting `isBlocked`'s `.matches()` call inside the MutationObserver callback, which was uncatchable from our `try/catch` around `record()`. The path is hardened in newer alphas.

## 0.2.1

- Fix: chars-remaining counter no longer hijacks the first rating tile. The counter previously targeted an ambiguous selector (`.fb-cnt form > div > div`) that resolved to the first rating card after the first textarea input, overwriting the "Needs work" emoji with the chars-remaining text. Now uses a stable `[data-role="charcount"]` hook.
- Fix: panel layout no longer clips the Send Feedback button on small viewports when the share-email checkbox is shown. Tightened vertical spacing around the textarea, char count, screenshot row, email row, and submit button, and gave the mobile breakpoint more `max-height` headroom.

## 0.2.0

- Auto-detect OS color scheme via `prefers-color-scheme`. Widget picks `DARK_THEME` or `DEFAULT_THEME` (light) automatically.
- Defaults to `DARK_THEME` when no preference is reported (SSR, old browsers, no signal).
- Live theme swap when the OS scheme flips while the widget is mounted (no re-init needed).
- Explicit `theme` prop still wins. Passing `theme` disables auto-detection until you clear it (pass `theme: undefined` via `update()`).
- New helper `resolveTheme(userTheme)` exported from the vanilla entry for advanced consumers.

## 0.1.0

- Initial release. Vanilla, React, and IIFE builds of `@usero/sdk`.
