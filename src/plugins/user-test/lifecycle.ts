// Pause + finish orchestration for the user-test plugin. pauseFlow handles a
// hard navigation (pagehide) by stopping the recorder WITHOUT finalising so the
// session can resume on return; onPageHidden / onPageVisible keep the recorder
// running across a tab switch and restart the mic only if it died; finishFlow is the real
// terminal path (explicit Finish tap) that drains uploads, finalises
// server-side, and renders the thanks screen. Both tie together the recorder,
// session, and ui modules.

import type { PluginContext } from '../../plugin'
import { releaseMicLease } from './lease'
import {
	flushMuteIfActive,
	flushPendingFromIdb,
	MIC_UNMUTE_GRACE_MS,
	needsMicRestart,
	onlyMicMuted,
	startRecording,
	stopRecording,
	waitForUnmute,
} from './recorder'
import { clearActiveSession, finaliseSession, persistActiveSession, postPayout, submitSurveyAnswer } from './session'
import { computeReplayOffsetMs, type PaymentSummary, type RecorderStore } from './shared'
import { renderIndicatorState, showResumedToast, showThanksScreen } from './ui'

// Pause the recording for a hard navigation or a back-forward cache entry (pagehide)
// WITHOUT finalising. The browser is about to tear down the MediaStream, so we stop the
// recorder and let its queued chunk uploads race the unload on `keepalive`. The
// session stays open server-side; it resumes on return (storage carries the
// resume pointer), or the server-side stale sweep finalises it after ~10 min if
// the participant never comes back. This replaces the old pagehide->finalise,
// which permanently closed a session the participant intended to continue.
//
// Idempotent + non-destructive: it does NOT set finishFlowRan or move the
// indicator to a terminal state, so a real Finish tap after resume still works.
// Safe to call repeatedly (stopRecording tolerates an already-stopped recorder).
export function pauseFlow(store: RecorderStore): void {
	if (store.cancelled) return
	// Already finishing/finished for real: nothing to pause.
	if (store.finishFlowRan || store.indicatorState === 'finishing' || store.indicatorState === 'done') return
	// No live session yet (still creating/adopting): nothing to persist or stop.
	if (!store.sessionId) return
	// Flag paused BEFORE stopRecording so the final trailing `dataavailable` chunk
	// that recorder.requestData()/stop() flushes (which routes through
	// enqueueChunk -> persistActiveSession) writes 'paused' and keeps pausedAt,
	// rather than overwriting the entry with 'active' and dropping the idle clock.
	store.paused = true
	// Flag unloading alongside it so enqueueChunk routes that same trailing
	// chunk through sendBeacon (fetch is cancelled on teardown) and forces the
	// fetch fallback onto keepalive.
	store.unloading = true
	flushMuteIfActive(store)
	stopRecording(store)
	releaseMicLease(store)
	// Mark the persisted state paused at the current chunk index. The queued
	// uploads (each `keepalive` where small enough) continue draining as the
	// page unloads; the resume picks up from store.chunkIndex.
	persistActiveSession(store, 'paused')
}

function isTerminal(store: RecorderStore): boolean {
	return store.cancelled || store.sessionClosed || store.finishFlowRan || store.indicatorState === 'finishing' || store.indicatorState === 'done' || store.indicatorState === 'error'
}

// Tab hidden: flush what is buffered (by beacon, in case the tab is frozen or killed) and keep recording.
export function onPageHidden(store: RecorderStore): void {
	if (store.hidden || isTerminal(store) || !store.sessionId) return
	store.hidden = true
	const recorder = store.recorder
	if (recorder && recorder.state === 'recording') {
		store.hideFlushPending = true
		try {
			recorder.requestData()
		} catch {
			store.hideFlushPending = false
		}
	}
	persistActiveSession(store, 'paused')
}

// Tab visible again (or restored from the back-forward cache). No work unless the mic actually stopped.
export async function onPageVisible(store: RecorderStore, ctx: PluginContext): Promise<void> {
	store.hidden = false
	store.hideFlushPending = false
	if (isTerminal(store) || !store.sessionId || store.micAcquiring) return
	const wasPaused = store.paused
	store.paused = false
	store.unloading = false
	const recorder = store.recorder
	const tracks = store.stream ? store.stream.getAudioTracks() : []
	// A denied or absent mic stays failed until the chip is tapped, even after a bfcache restore: no surprise prompt.
	if (store.micFailReason === 'blocked' || store.micFailReason === 'not-found') {
		persistActiveSession(store, 'active')
		return
	}
	// The mic had already failed before the hide: the chip still shows that, nothing to restart.
	if (!wasPaused && !recorder && !store.hasMicPermission) {
		persistActiveSession(store, 'active')
		return
	}
	if (!wasPaused && recorder && !needsMicRestart(recorder.state, tracks)) {
		keepRecording(store, recorder)
		return
	}
	// A track muted only for a moment (iOS at visibilitychange) is not worth a restart and a toast.
	if (!wasPaused && recorder && onlyMicMuted(recorder.state, tracks)) {
		await waitForUnmute(tracks, MIC_UNMUTE_GRACE_MS)
		if (isTerminal(store) || store.hidden || store.micAcquiring || store.recorder !== recorder) return
		if (!needsMicRestart(recorder.state, tracks)) {
			keepRecording(store, recorder)
			return
		}
	}
	ctx.logger.warn('mic stopped while the tab was hidden, restarting')
	persistActiveSession(store, 'active')
	store.lastMicReacquireAt = Date.now()
	store.resumed = true
	await startRecording(store, ctx)
	showResumedToast(store)
}

function keepRecording(store: RecorderStore, recorder: MediaRecorder): void {
	if (recorder.state === 'paused') {
		try { recorder.resume() } catch { /* restarts on the next device signal */ }
	}
	persistActiveSession(store, 'active')
}

export async function finishFlow(store: RecorderStore, ctx: PluginContext, opts: { showThanks: boolean }): Promise<void> {
	if (store.cancelled) return
	// Short-circuit re-entry. The pagehide handler and the manual Finish click
	// can race; server is also idempotent on a second finalise call, but doing
	// the local work twice (flushing mute, draining queues, etc.) is wasted.
	if (store.finishFlowRan) return
	if (store.indicatorState === 'finishing' || store.indicatorState === 'done') return
	store.finishFlowRan = true
	store.indicatorState = 'finishing'
	store.card = 'none'
	flushMuteIfActive(store)
	renderIndicatorState(store)

	stopRecording(store)
	releaseMicLease(store)
	store.stoppedAt ??= Date.now()
	// Wait for the queued uploads to drain. Each upload already has its own
	// retry/backoff; this just lets them finish before finalise fires.
	await store.uploadQueue
	await flushPendingFromIdb(store, ctx)

	const durationSeconds = (store.stoppedAt - store.startedAt) / 1000
	// Replay linkage, sent on every finalise call (the server stores
	// idempotently). replayOffsetMs = audio t=0 relative to the first replay leg.
	const replayLinkage: { sdkSessionId?: string; replayOffsetMs?: number } = {}
	const linkageSdkSessionId = ctx.getSdkSessionId ? ctx.getSdkSessionId() : undefined
	if (linkageSdkSessionId) replayLinkage.sdkSessionId = linkageSdkSessionId
	// Last chance to pin the replay epoch (replay plugin published after the mic started).
	if (store.replayStartedAt === null && store.freshStart && ctx.getReplayStartMs) {
		store.replayStartedAt = ctx.getReplayStartMs()
	}
	const replayOffsetMs = computeReplayOffsetMs(store.audioStartedAt, store.replayStartedAt)
	if (replayOffsetMs !== null) replayLinkage.replayOffsetMs = replayOffsetMs
	// Payment summary from the first finalise response drives the finished screen
	// (complete vs ended-early, reward headline, one-tap payout default).
	let payment: PaymentSummary | null = null
	if (store.sessionId) {
		// First finalise carries durationSeconds + mutedSegments + any un-acked
		// notes (recovery channel). End-of-test note is sent via a second
		// finalise call from the thanks screen.
		const unackedNotes = store.notes.filter(n => !n.acked).map(n => ({ atMs: n.atMs, text: n.text }))
		const result = await finaliseSession(store.options.apiUrl, store.sessionId, durationSeconds, {
			mutedSegments: store.mutedSegments,
			notes: unackedNotes,
			completedTaskIds: store.tasks.slice(0, store.taskIndex).map(t => t.id),
			...replayLinkage,
		})
		if (result.ok) {
			payment = result.payment
			// Mark the un-acked notes we just shipped as acked so the second
			// finalise call doesn't resend them.
			for (const n of store.notes) {
				if (!n.acked) n.acked = true
			}
		}
		store.indicatorState = result.ok ? 'done' : 'error'
		// Genuine, server-confirmed finalisation: clear the persisted resume
		// state so a later unrelated visit never tries to resume this closed
		// session. On error we keep it so the resume / server stale sweep can
		// still own the session.
		if (result.ok) clearActiveSession()
	} else {
		store.indicatorState = 'error'
	}
	if (store.indicatorState === 'error') {
		// Re-arm the guard so Retry (or the connection coming back) runs finalise again.
		store.finishFlowRan = false
		window.addEventListener('online', () => { if (store.indicatorState === 'error') void finishFlow(store, ctx, opts) }, { once: true })
	}
	renderIndicatorState(store)

	if (opts.showThanks && store.indicatorRoot && store.indicatorState === 'done') {
		showThanksScreen(store.indicatorRoot, {
			payment,
			onPayout: async destination => {
				if (!store.sessionId) return false
				return postPayout(store.options.apiUrl, store.sessionId, destination, ctx.logger)
			},
			onResume: () => {
				// Re-arm an ended-early session: the recording was already stopped +
				// finalised, so resuming starts a fresh recording leg under the same
				// sessionId. The server is idempotent on a later finalise; the new
				// audio chunks continue the same R2 prefix. Reset the finish guard
				// and timeline anchor so the next Finish re-evaluates completion.
				store.finishFlowRan = false
				store.indicatorState = 'recording'
				store.startedAt = Date.now()
				store.stoppedAt = null
				store.muted = false
				store.mutedSinceMs = null
				// Re-arm the persisted resume state: the participant chose to keep
				// going, so a hard navigation during this new leg should resume too.
				persistActiveSession(store, 'active')
				renderIndicatorState(store)
				void startRecording(store, ctx)
			},
			onSubmitNote: async text => {
				if (!store.sessionId) return
				store.endNote = text
				// Second finalise only carries the late-binding fields. mutedSegments
				// already landed on call 1, server stores idempotently, no need to
				// resend. Include any notes that arrived (or failed to ack) between
				// the two calls.
				const stillUnacked = store.notes.filter(n => !n.acked).map(n => ({ atMs: n.atMs, text: n.text }))
				const result = await finaliseSession(store.options.apiUrl, store.sessionId, durationSeconds, {
					endNote: text,
					notes: stillUnacked,
					...replayLinkage,
				})
				if (!result.ok) throw new Error('finalise failed')
				for (const n of store.notes) {
					if (!n.acked) n.acked = true
				}
			},
			onSkip: () => { /* nothing to send */ },
			survey: store.survey,
			onSubmitSurvey: async answer => {
				if (!store.sessionId) return
				await submitSurveyAnswer(store.options.apiUrl, store.sessionId, answer, store.survey?.formId ?? null)
			},
		})
	}
}
