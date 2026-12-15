// The recorder half of userTest(), loaded by the plugin entry only once gate.ts finds a test running on this page.

import type { PluginContext } from '../../plugin'
import { DEFAULT_API_URL } from '../../types'
import { finishFlow, onPageHidden, onPageVisible, pauseFlow } from './lifecycle'
import { releaseMicLease } from './lease'
import { startRecording, stopRecording, toggleMute } from './recorder'
import {
	adoptSession,
	clearActiveSession,
	createSession,
	getAdoptSessionId,
	persistActiveSession,
	postNoteWithRetry,
	readTesterName,
} from './session'
import {
	type ActiveSessionState,
	DEFAULT_OPTIONS,
	type InFlightNote,
	type RecorderStore,
	type UserTestOptions,
	type UserTestSurveyConfig,
	type UserTestTask,
} from './shared'
import {
	buildIndicator,
	closeNotePopover,
	finishConfirmPointer,
	finishTap,
	installTasksToggle,
	openNotePopover,
	renderIndicatorState,
	renderNotesCount,
	renderTasks,
	showMuteToast,
	showSessionEndedScreen,
	writeTasksPanelOpen,
} from './ui'
import { renderCard } from './card'
import { watchPlacement } from './placement'
import { closeStart, openStart } from './start-dialog'
import { createStore } from './store'

// Runs after the entry has picked the slug, resolved the resume state and re-seated the sdkSessionId.
export function startUserTest(ctx: PluginContext, options: UserTestOptions, slug: string, resumable: ActiveSessionState | null): void {
	const merged: Required<UserTestOptions> = {
		queryParam: options.queryParam ?? DEFAULT_OPTIONS.queryParam,
		chunkSeconds: options.chunkSeconds ?? DEFAULT_OPTIONS.chunkSeconds,
		apiUrl: options.apiUrl ?? DEFAULT_OPTIONS.apiUrl,
		testerName: options.testerName ?? DEFAULT_OPTIONS.testerName,
		hideIndicator: options.hideIndicator ?? DEFAULT_OPTIONS.hideIndicator,
	}
	const isResume = resumable !== null

	const apiUrl = merged.apiUrl || ctx.baseUrl || DEFAULT_API_URL
	const store = createStore(slug, { ...merged, apiUrl }, resumable)
	ctx.setStore(store)

	// Terminal close handler invoked by the chunk-upload path when the
	// server reports the session is already closed (409 + closeResume) while
	// recording, e.g. finalise was triggered elsewhere or the stale sweep
	// closed it. Mirror the adopt-time 'closed' branch below: stop recording,
	// clear the resume pointer so a later visit never resurrects it, and show
	// the honest terminal "this test session ended" notice. No retries.
	store.onSessionClosed = (): void => {
		if (store.cancelled) return
		ctx.logger.info('user-test session closed by server during upload; stopping recording')
		stopRecording(store)
		releaseMicLease(store)
		clearActiveSession()
		store.indicatorState = 'done'
		closeStart(store)
		if (store.indicatorRoot && !merged.hideIndicator) {
			showSessionEndedScreen(store.indicatorRoot)
		}
	}

	const finishNow = (): void => void finishFlow(store, ctx, { showThanks: true })
	const onFinish = (): void => finishTap(store, finishNow)
	const onToggleTasks = (): void => {
		store.tasksPanelOpen = !store.tasksPanelOpen
		writeTasksPanelOpen(store.tasksPanelOpen)
		renderTasks(store)
	}
	const nextTask = (): void => {
		store.taskIndex += 1
		persistActiveSession(store, 'active')
		renderTasks(store)
	}
	store.cardActions = { finish: onFinish, finishNow, nextTask, toggleTasks: onToggleTasks, retryMic: () => void startRecording(store, ctx) }

	const onToggleMute = (): void => {
		if (!store.hasMicPermission) {
			// In the failed terminal state the chip is a retry button:
			// re-attempt mic acquisition. Ignore taps while still
			// acquiring (connecting state is unfocusable anyway).
			if (!store.micAcquiring && store.indicatorState !== 'finishing' && store.indicatorState !== 'done' && store.indicatorState !== 'error') {
				void startRecording(store, ctx)
			}
			return
		}
		// Silent-mic warning is also a retry affordance: the participant
		// has likely switched their input device, so re-acquire the mic
		// rather than toggling mute. startRecording tears down the old
		// stream + monitor and re-runs detection on the fresh track.
		if (store.micSilent && !store.micAcquiring && store.indicatorState !== 'finishing' && store.indicatorState !== 'done' && store.indicatorState !== 'error') {
			void startRecording(store, ctx)
			return
		}
		const ok = toggleMute(store)
		if (!ok) return
		if (store.muted) {
			// Muting is intentional silence: drop any active silent-mic
			// warning so the two states don't fight. The monitor's
			// onChange suppresses re-raising it while muted.
			store.micSilent = false
			showMuteToast(store)
		}
		renderIndicatorState(store)
	}

	const closeNote = (): void => closeNotePopover(store)
	const onOpenNote = (): void => {
		if (store.notesPopoverOpen) { closeNote(); return }
		openNotePopover(
			store,
			text => {
				const atMs = store.notePopoverAtMs ?? Math.max(0, Date.now() - store.startedAt)
				const note: InFlightNote = { atMs, text, acked: false }
				store.notes.push(note)
				closeNote()
				renderNotesCount(store)
				// UI never blocks on the POST. On success we mark the note
				// acked; on failure (after one retry) it stays unacked and
				// gets included in the finalise notes batch as a recovery
				// channel. Server dedupes by (sessionId, atMs, text).
				if (store.sessionId) {
					const sessionId = store.sessionId
					void (async (): Promise<void> => {
						const result = await postNoteWithRetry(store.options.apiUrl, sessionId, atMs, text, ctx.logger)
						if (result.ok) {
							note.acked = true
							if (result.id) note.serverId = result.id
						}
					})()
				}
			},
			() => closeNote(),
		)
	}

	if (!merged.hideIndicator) {
		const host = document.createElement('div')
		host.setAttribute('data-usero-user-test', 'true')
		document.body.appendChild(host)
		store.indicator = host
		store.indicatorRoot = buildIndicator(host, store, {
			onFinish,
			onToggleTasks,
			onToggleMute,
			onOpenNote,
		})
		// From the first frame: a new test gets the start dialog (a tester nearly talked before the mic was on), a
		// resumed leg whose mic already went live gets the small connecting card.
		if (store.audioStartedAt === null) openStart(store)
		else store.card = 'connecting'
		renderIndicatorState(store)
		renderNotesCount(store)
		store.placementCleanup = watchPlacement(store, finishNow)
	}

	// Outside-click + Escape close the notes popover (and the Finish confirm). The task card stays: it has
	// its own Hide. composedPath checks shadow ancestry so taps on the pill itself don't dismiss.
	const outsidePointer = (event: PointerEvent): void => {
		const host = store.indicator
		if (!host) return
		const path = event.composedPath()
		finishConfirmPointer(store, path)
		if (!path.includes(host) && store.notesPopoverOpen) closeNote()
	}
	const onKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && store.notesPopoverOpen) closeNote()
	}
	store.outsidePointerHandler = outsidePointer
	store.keydownHandler = onKeydown
	document.addEventListener('pointerdown', outsidePointer, true)
	document.addEventListener('keydown', onKeydown)

	const pageHide = (): void => {
		// PAUSE, do not finalise. A hard navigation (e.g. an OAuth round
		// trip) or a back-forward cache entry destroys the MediaStream, but
		// the session must survive so recording resumes on return. We stop
		// the recorder, mark the persisted state paused, and let queued chunk
		// uploads race the unload on `keepalive`. Finalisation comes only from
		// an explicit Finish tap or the server-side stale sweep. See pauseFlow.
		pauseFlow(store)
	}
	store.pageHideHandler = pageHide
	window.addEventListener('pagehide', pageHide)
	const pageShow = (event: PageTransitionEvent): void => {
		if (event.persisted) void onPageVisible(store, ctx)
	}
	store.pageShowHandler = pageShow
	window.addEventListener('pageshow', pageShow)

	// A tab switch keeps recording: hidden flushes (iOS can kill a
	// background tab without pagehide), visible restarts only a dead mic.
	const onVisibilityChange = (): void => {
		if (document.visibilityState === 'hidden') onPageHidden(store)
		else void onPageVisible(store, ctx)
	}
	store.visibilityHandler = onVisibilityChange
	document.addEventListener('visibilitychange', onVisibilityChange)

	void (async (): Promise<void> => {
		// Resolve the session for this leg. Three paths:
		//   1. RESUME (storage has a non-stale session): ADOPT the existing
		//      id. Never create a new one. Works even when the URL lost its
		//      `?usero_test`/`uts` params after a hard navigation.
		//   2. Entry-screen created session (`uts` in URL): ADOPT it.
		//   3. Open test (old link, no uts): CREATE a fresh session.
		// adopt is an idempotent GET, so re-adopting a still-active session
		// on resume is safe and does not disturb its server state.
		const adoptId = resumable?.sessionId ?? getAdoptSessionId()
		let created: { sessionId: string; clientId: string; tasks: UserTestTask[]; survey: UserTestSurveyConfig | null } | null
		if (adoptId) {
			const adopted = await adoptSession(apiUrl, adoptId)
			if (store.cancelled) return
			if (adopted.kind === 'closed') {
				// The server says this session is already finalised/failed (e.g.
				// closed by the stale sweep). Resume must NOT resurrect it and
				// upload post-finalise chunks. Clear the resume pointer and stop:
				// no recording, no error UI (the test is legitimately over).
				ctx.logger.info('user-test session already closed on adopt; not resuming')
				clearActiveSession()
				// Don't leave the participant on a silent page with no idea the
				// test ended. Show a brief, honest terminal notice (no actions,
				// nothing to resume). Skip when the indicator is suppressed.
				closeStart(store)
				if (store.indicatorRoot && !merged.hideIndicator) {
					showSessionEndedScreen(store.indicatorRoot)
				}
				return
			}
			if (adopted.kind === 'error') {
				// Transient adopt failure (offline, 5xx), not a server "closed": KEEP the resume state so a reload can
				// retry (clearing it would strand a live session). Stop this leg and show the retry-able error UI.
				ctx.logger.warn('user-test adopt failed transiently on resume; keeping resume state for retry')
				store.indicatorState = 'error'
				renderIndicatorState(store)
				return
			}
			created = adopted.kind === 'ok' ? adopted : null
		} else {
			created = await createSession(apiUrl, slug, readTesterName(merged.testerName))
			if (store.cancelled) return
		}
		if (!created) {
			ctx.logger.error(adoptId ? 'failed to adopt user-test session' : 'failed to create user-test session')
			// createSession failure path: a resume's adopt failures returned above, so the isResume clear is defensive.
			if (isResume) clearActiveSession()
			store.indicatorState = 'error'
			renderIndicatorState(store)
			return
		}
		store.sessionId = created.sessionId
		store.clientId = created.clientId
		// Resolve the per-tab sdkSessionId now (once) so it can be durably
		// mirrored into the resume state and sent on finalise. On resume this
		// is the SAME id we re-seated synchronously above (so the post-nav
		// replay row joins this audio session); on a fresh start it is the
		// tab's id. Null when replay/core accessor is absent (no link to keep).
		store.sdkSessionId = ctx.getSdkSessionId ? ctx.getSdkSessionId() : null
		// Persist (or refresh) the resume pointer now that we have a session
		// id (and the sdkSessionId), BEFORE the first chunk flushes, so a hard
		// navigation in the first few seconds of recording still resumes AND
		// keeps the replay link.
		persistActiveSession(store, 'active')
		// First chance to pin the replay epoch (a fresh start only: on resume
		// the core holds the post-nav leg's epoch, which is the wrong anchor).
		// The replay plugin may publish later; the recorder start retries.
		if (store.freshStart && store.replayStartedAt === null && ctx.getReplayStartMs) {
			store.replayStartedAt = ctx.getReplayStartMs()
		}
		store.tasks = created.tasks
		store.survey = created.survey
		if (store.tasks.length > 0 && store.indicatorRoot && !merged.hideIndicator) {
			const bar = store.indicatorRoot.querySelector('.bar')
			const finishBtn = bar?.querySelector('.finish-btn')
			if (bar instanceof HTMLElement && finishBtn instanceof HTMLElement && !bar.querySelector('.tasks-btn')) {
				installTasksToggle(bar, finishBtn, store, onToggleTasks)
			}
			renderTasks(store)
		}
		await startRecording(store, ctx)
		// Mic is live: the start dialog says so itself; otherwise swap the small "connecting" card for "you're live", then
		// the current task. A failed mic leaves the chip and its hint.
		store.card = store.hasMicPermission && store.startDialog === 'closed' ? 'live' : 'none'
		store.resumed = false
		renderIndicatorState(store)
		window.setTimeout(() => {
			if (store.card !== 'live') return
			store.card = 'none'
			renderCard(store)
		}, 2800)
	})()
}

export function stopUserTest(ctx: PluginContext): void {
	const store = ctx.getStore<RecorderStore>()
	if (!store) return
	store.cancelled = true
	if (store.pageHideHandler) {
		window.removeEventListener('pagehide', store.pageHideHandler)
		store.pageHideHandler = null
	}
	if (store.pageShowHandler) {
		window.removeEventListener('pageshow', store.pageShowHandler)
		store.pageShowHandler = null
	}
	if (store.visibilityHandler) {
		document.removeEventListener('visibilitychange', store.visibilityHandler)
		store.visibilityHandler = null
	}
	stopRecording(store)
	releaseMicLease(store)
	if (store.outsidePointerHandler) {
		document.removeEventListener('pointerdown', store.outsidePointerHandler, true)
		store.outsidePointerHandler = null
	}
	if (store.keydownHandler) {
		document.removeEventListener('keydown', store.keydownHandler)
		store.keydownHandler = null
	}
	store.keyboardWatcherCleanup?.()
	store.keyboardWatcherCleanup = null
	store.placementCleanup?.()
	store.placementCleanup = null
	for (const id of store.muteToastTimers) {
		try { window.clearTimeout(id) } catch { /* ignore */ }
	}
	store.muteToastTimers = []
	for (const id of store.resumeToastTimers) {
		try { window.clearTimeout(id) } catch { /* ignore */ }
	}
	store.resumeToastTimers = []
	if (store.indicator && store.indicator.parentNode) {
		store.indicator.parentNode.removeChild(store.indicator)
	}
	store.indicator = null
	store.indicatorRoot = null
}
