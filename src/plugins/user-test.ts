// User-testing-mode plugin for the Usero widget.
//
// Activates ONLY when the host page URL carries `?usero_test=<slug>`. When
// active, it:
//   1. Creates a UserTestSession on the SaaS side via
//      POST /api/user-test-sessions
//   2. Starts a MediaRecorder on the user's microphone (Opus in WebM) and
//      ships chunks every `chunkSeconds` to
//      PUT /api/user-test-sessions/:id/chunk?index=N
//   3. Renders a small floating "recording" indicator with a Finish button
//      bottom-center so the tester can stop on their own.
//   4. On Finish, flushes any buffered chunks and calls
//      POST /api/user-test-sessions/:id/finalise.
//
// Tab switches: `visibilitychange -> hidden` only flushes the buffered audio (by
// beacon) and keeps recording. On return, the mic is restarted only if the
// browser ended or muted the track, and the indicator shows a failed restart.
//
// Resume across hard navigations: `pagehide` PAUSES rather than finalises. The
// recorder stops and queued chunks drain on `keepalive`, but the session stays
// open server-side (a back-forward cache restore restarts it on `pageshow`). Resume state
// ({ slug, sessionId, nextChunkIndex, startedAt }) is persisted per-origin in
// localStorage (`usero:user-test:active-session`). On init, a non-stale entry
// (< 2h old) makes the plugin re-adopt that session and continue recording from
// nextChunkIndex, even when the URL no longer carries `?usero_test`/`uts` (e.g.
// after an OAuth round-trip). The mic permission is already granted on the same
// origin, so no second prompt. The rrweb DOM recorder resumes on its own: the
// session-replay plugin re-inits on the fresh document, reuses the same
// sdkSessionId from sessionStorage, and the server stitches the replay across
// the gap. Finalisation comes only from an explicit Finish or the server-side
// stale-session sweep (~10 min of no chunks); see recoverStuckUserTestSessions
// in the feedback repo.
//
// Mic-permission denied is non-fatal: the session is still created (the
// session-replay plugin keeps recording in parallel) and the indicator
// shows a "no audio" hint. The SaaS side detects audio presence from the
// first chunk; if no chunks land, hasAudio stays false there too.
//
// Bundle hygiene: this entry ships to every page of the host site, so it only
// runs the gate (user-test/gate.ts) and imports the recorder and its UI
// (user-test/run.ts) on demand, when a test is running. A page with no test
// never downloads them. No rrweb or other heavy deps; the floating UI is
// shadow-DOM scoped so host page CSS can't leak in.
//
// Privacy: only the microphone is recorded. We never read DOM text, never
// touch the camera, and never persist audio in the browser past the
// IndexedDB fallback (cleared on successful upload).

import type { UseroPlugin } from '../plugin'
import { clearActiveSession, DEFAULT_QUERY_PARAM, getTestSlug, readActiveSession } from './user-test/gate'
import type { UserTestOptions } from './user-test/shared'

export type { UserTestOptions } from './user-test/shared'
// Pure, side-effect-free silence helpers. Re-exported at the package's public
// surface (they were top-level exports of this module before the split).
export { isStreamSilent, rmsDbFromSamples } from './user-test/silence'

type RunModule = typeof import('./user-test/run')

export function userTest(options: UserTestOptions = {}): UseroPlugin {
	let run: RunModule | null = null
	// Bumped by every init and destroy, so a chunk that lands after a destroy or re-init (React StrictMode) never starts.
	let generation = 0

	return {
		name: 'user-test',
		onInit(ctx) {
			if (typeof window === 'undefined' || typeof document === 'undefined') return
			const current = ++generation
			const urlSlug = getTestSlug(options.queryParam ?? DEFAULT_QUERY_PARAM)
			// Resume source of truth: a non-stale persisted session for THIS origin
			// means a test is in progress, even when the URL no longer carries
			// `?usero_test`/`uts` (the common case after an OAuth round-trip strips
			// the params). We resume it unless the URL explicitly names a DIFFERENT
			// slug (a fresh test on the same origin supersedes a stale-but-in-window
			// leftover, so we drop the old one rather than resuming the wrong test).
			const resumeState = readActiveSession()
			const resumable = resumeState && (!urlSlug || urlSlug === resumeState.slug) ? resumeState : null
			if (resumeState && !resumable) {
				// URL names a different test than the persisted one: the old session
				// is abandoned in favour of the new test. Clear it so we don't leave
				// a dangling resume pointer (the server stale sweep finalises it).
				clearActiveSession()
			}

			const slug = resumable?.slug ?? urlSlug
			if (!slug) return

			// CRITICAL replay-link fix: re-seat the per-tab sdkSessionId from the
			// durable resume state SYNCHRONOUSLY, before anything else. A cross-origin
			// hard nav wiped sessionStorage, so without this the resumed session-replay
			// plugin would mint a NEW sdkSessionId; the post-nav replay row would then
			// no longer share an id with this audio session, the finalise
			// (clientId, sdkSessionId) join would miss, and the dashboard would hide a
			// perfectly-recorded replay. reseatSdkSessionId writes sessionStorage AND
			// the core cache, so it corrects the id whether session-replay's onInit
			// runs after this (reads the re-seated value) or already ran (cache fixed,
			// and its own finalise reads through the cache). No-ops on a bad/absent id.
			if (resumable?.sdkSessionId && ctx.reseatSdkSessionId) {
				ctx.reseatSdkSessionId(resumable.sdkSessionId)
			}

			return import(/* webpackChunkName: "usero-user-test" */ './user-test/run').then(mod => {
				run = mod
				if (current === generation) mod.startUserTest(ctx, options, slug, resumable)
			})
		},
		onDestroy(ctx) {
			generation += 1
			run?.stopUserTest(ctx)
		},
	}
}
