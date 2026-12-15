// On-page UI for the user-test plugin: the floating recorder bar, the mic chip state machine, the Finish confirm,
// the notes popover and the toasts. The status and task card lives in card.ts, the finished screens in thanks.ts.
// Shadow-DOM scoped so host CSS can't leak in. No network: every function reads/writes the DOM and the store.

import { BAR_CSS } from './bar-css'
import { renderCard } from './card'
import { renderStart } from './start-dialog'
import {
	type IndicatorCallbacks,
	MIC_ICON_SVG,
	MIC_MUTED_ICON_SVG,
	NOTE_ICON_SVG,
	type RecorderStore,
	TASKS_PANEL_OPEN_STORAGE_KEY,
} from './shared'
import { THANKS_CSS } from './thanks-css'

export { showSessionEndedScreen, showThanksScreen } from './thanks'

// How far the visual viewport must be inset from the layout viewport before we
// treat it as an open soft keyboard. Mobile URL-bar collapse and minor browser
// chrome churn produce small insets (< ~60px); keyboards are 150px+.
const KEYBOARD_OPEN_MIN_INSET_PX = 80

// Pure keyboard-inset math, exported for unit tests. The soft keyboard shrinks
// the VISUAL viewport but not the LAYOUT viewport that position:fixed anchors
// to, so the gap between the two (accounting for any visual-viewport pan via
// offsetTop) is the height of the strip the keyboard covers.
export function computeKeyboardInset(innerHeight: number, viewportHeight: number, viewportOffsetTop: number): number {
	return Math.max(0, Math.round(innerHeight - (viewportHeight + viewportOffsetTop)))
}

// Keeps the floating anchor riding above the mobile soft keyboard. Writes
// --keyboard-inset / --vv-height custom properties plus data attributes that
// the stylesheet keys off. Coalesces resize + scroll events into one rAF per
// frame; scroll-sourced updates suppress the bottom transition so tracking
// stays 1:1 while panning. Returns null when visualViewport is unsupported.
function installKeyboardInsetWatcher(anchor: HTMLElement): (() => void) | null {
	const viewport = window.visualViewport
	if (!viewport) return null
	let rafId = 0
	let lastInset = -1
	let resizeSeen = false
	const apply = (): void => {
		rafId = 0
		const fromResize = resizeSeen
		resizeSeen = false
		const inset = computeKeyboardInset(window.innerHeight, viewport.height, viewport.offsetTop)
		if (inset === lastInset) return
		lastInset = inset
		anchor.setAttribute('data-vv-scrolling', fromResize ? 'false' : 'true')
		anchor.style.setProperty('--keyboard-inset', `${inset}px`)
		anchor.style.setProperty('--vv-height', `${Math.round(viewport.height)}px`)
		anchor.setAttribute('data-keyboard-open', inset >= KEYBOARD_OPEN_MIN_INSET_PX ? 'true' : 'false')
	}
	const schedule = (): void => {
		if (rafId === 0) rafId = window.requestAnimationFrame(apply)
	}
	const onResize = (): void => { resizeSeen = true; schedule() }
	const onScroll = (): void => { schedule() }
	viewport.addEventListener('resize', onResize)
	viewport.addEventListener('scroll', onScroll)
	// Seed once so a panel opened with the keyboard already up starts correct.
	resizeSeen = true
	apply()
	return (): void => {
		viewport.removeEventListener('resize', onResize)
		viewport.removeEventListener('scroll', onScroll)
		if (rafId !== 0) window.cancelAnimationFrame(rafId)
	}
}

function el(tag: string, className: string): HTMLElement {
	const node = document.createElement(tag)
	node.className = className
	return node
}

export function buildIndicator(host: HTMLElement, store: RecorderStore, callbacks: IndicatorCallbacks): ShadowRoot {
	const root = host.attachShadow({ mode: 'open' })
	const style = document.createElement('style')
	style.textContent = BAR_CSS + THANKS_CSS
	const anchor = el('div', 'anchor')
	store.keyboardWatcherCleanup = installKeyboardInsetWatcher(anchor)

	// Toast slot: helper messages render here above the bar.
	const toastSlot = el('div', 'toast-slot')
	const notePopover = el('div', 'note-popover')
	notePopover.hidden = true

	const confirm = el('div', 'finish-confirm')
	confirm.hidden = true
	confirm.setAttribute('role', 'alertdialog')
	confirm.setAttribute('aria-modal', 'true')
	confirm.setAttribute('aria-labelledby', 'usero-finish-q')
	confirm.innerHTML = '<p class="q" id="usero-finish-q">Finish the test?<span>This stops the recording.</span></p><button type="button" class="btn">Keep going</button><button type="button" class="btn btn-end">Finish and stop</button>'

	// Status and task card: mic connecting, live, saving, the current task.
	const card = el('div', 'card')
	card.hidden = true
	card.setAttribute('role', 'status')
	card.setAttribute('aria-live', 'polite')

	const bar = el('div', 'bar')
	bar.setAttribute('role', 'status')
	bar.setAttribute('aria-live', 'polite')

	// Mic chip = real button. States driven by data-mic-state.
	const micBtn = document.createElement('button')
	micBtn.type = 'button'
	micBtn.className = 'mic'
	micBtn.setAttribute('data-mic-state', 'recording')
	micBtn.setAttribute('aria-pressed', 'false')
	micBtn.setAttribute('aria-label', 'Mute microphone')
	const dot = el('span', 'dot')
	dot.setAttribute('data-state', store.indicatorState)
	const micIcon = el('span', 'mic-icon')
	micIcon.innerHTML = MIC_ICON_SVG
	micIcon.setAttribute('aria-hidden', 'true')
	const micLabel = el('span', 'mic-label')
	micLabel.textContent = 'Recording'
	micBtn.append(dot, micIcon, micLabel)
	micBtn.addEventListener('click', callbacks.onToggleMute)
	bar.appendChild(micBtn)

	// Notes button: icon-only by default, grows to show count once notes exist.
	const noteBtn = document.createElement('button')
	noteBtn.type = 'button'
	noteBtn.className = 'note-btn'
	noteBtn.setAttribute('aria-label', 'Add a timestamped note')
	noteBtn.setAttribute('aria-expanded', 'false')
	noteBtn.setAttribute('data-has-notes', 'false')
	noteBtn.innerHTML = `<span class="note-icon" aria-hidden="true">${NOTE_ICON_SVG}</span><span class="note-count" hidden></span>`
	noteBtn.addEventListener('click', callbacks.onOpenNote)
	bar.append(noteBtn, el('span', 'spacer'))

	const btn = document.createElement('button')
	btn.type = 'button'
	btn.className = 'btn finish-btn'
	btn.textContent = 'Finish'
	btn.setAttribute('aria-expanded', 'false')
	btn.addEventListener('click', callbacks.onFinish)
	bar.appendChild(btn)

	if (store.tasks.length > 0) installTasksToggle(bar, btn, store, callbacks.onToggleTasks)

	anchor.append(toastSlot, notePopover, confirm, card, bar)
	root.append(style, anchor)
	return root
}

// A stray tap on Finish (beside Tasks) ended a test 35s in, so while recording Finish asks first. Retry stays one tap.
export function finishTap(store: RecorderStore, end: () => void): void {
	if (store.indicatorState === 'error') return end()
	if (store.finishConfirmOpen) return closeFinishConfirm(store)
	const root = store.indicatorRoot
	const pop = root?.querySelector<HTMLElement>('.finish-confirm')
	const [keep, yes] = pop?.querySelectorAll('button') ?? []
	if (!pop || !keep || !yes) return
	store.finishConfirmOpen = true
	keep.onclick = () => closeFinishConfirm(store)
	yes.onclick = () => { closeFinishConfirm(store, false); end() }
	// Two buttons, so Tab just swaps between them and focus stays in the confirm.
	pop.onkeydown = e => {
		if (e.key === 'Escape') closeFinishConfirm(store)
		else if (e.key === 'Tab') { e.preventDefault(); (e.target === keep ? yes : keep).focus() }
	}
	pop.hidden = false
	root?.querySelector('.finish-btn')?.setAttribute('aria-expanded', 'true')
	keep.focus({ preventScroll: true })
	renderCard(store)
}

// Closing without finishing says so, so nobody walks away thinking the test ended.
export function closeFinishConfirm(store: RecorderStore, stillRecording = true): void {
	store.finishConfirmOpen = false
	const root = store.indicatorRoot
	const pop = root?.querySelector<HTMLElement>('.finish-confirm')
	const btn = root?.querySelector<HTMLButtonElement>('.finish-btn')
	if (pop) pop.hidden = true
	btn?.setAttribute('aria-expanded', 'false')
	btn?.focus({ preventScroll: true })
	if (stillRecording) showRecordingToast(store, 'Still recording', 2600)
	renderCard(store)
}

// Document pointerdown: a tap anywhere but the confirm or Finish closes it, and recording carries on.
export function finishConfirmPointer(store: RecorderStore, path: EventTarget[]): void {
	const root = store.indicatorRoot
	if (!store.finishConfirmOpen || !root) return
	const pop = root.querySelector('.finish-confirm')
	const btn = root.querySelector('.finish-btn')
	if (!path.some(n => n === pop || n === btn)) closeFinishConfirm(store)
}

function taskLabel(store: RecorderStore): string {
	const n = store.tasks.length
	return store.taskIndex >= n ? 'Tasks done' : `Task ${store.taskIndex + 1}/${n}`
}

export function installTasksToggle(bar: HTMLElement, finishBtn: HTMLElement, store: RecorderStore, onToggleTasks: () => void): void {
	const tasksBtn = document.createElement('button')
	tasksBtn.type = 'button'
	tasksBtn.className = 'btn tasks-btn'
	tasksBtn.textContent = taskLabel(store)
	tasksBtn.setAttribute('aria-expanded', store.tasksPanelOpen ? 'true' : 'false')
	tasksBtn.addEventListener('click', onToggleTasks)
	bar.insertBefore(tasksBtn, finishBtn)
}

// The bar's task button mirrors the card: which task you're on, and whether the card is showing.
export function renderTasks(store: RecorderStore): void {
	const tasksBtn = store.indicatorRoot?.querySelector('.tasks-btn')
	if (tasksBtn instanceof HTMLElement) {
		tasksBtn.textContent = taskLabel(store)
		tasksBtn.setAttribute('aria-expanded', store.tasksPanelOpen ? 'true' : 'false')
	}
	renderCard(store)
}

// The task card starts open; a tester who hides it keeps it hidden across reloads in this tab.
export function readTasksPanelOpen(): boolean {
	try { return window.sessionStorage?.getItem(TASKS_PANEL_OPEN_STORAGE_KEY) !== '0' } catch { return true }
}
export function writeTasksPanelOpen(open: boolean): void {
	try { window.sessionStorage?.setItem(TASKS_PANEL_OPEN_STORAGE_KEY, open ? '1' : '0') } catch { /* ignore */ }
}

export function micChipState(store: RecorderStore): 'recording' | 'muted' | 'none' | 'connecting' | 'silent' | 'inactive' | 'elsewhere' {
	if (store.indicatorState === 'finishing' || store.indicatorState === 'done' || store.indicatorState === 'error') {
		return 'inactive'
	}
	if (store.micElsewhere) return 'elsewhere'
	if (!store.hasMicPermission) {
		// Pending getUserMedia: show "connecting" so granted users never flash the failure copy.
		if (store.micAcquiring) return 'connecting'
		return 'none'
	}
	if (store.muted) return 'muted'
	// Live track reading digital silence (dead mic or a virtual silent input). Warn, non-blocking.
	if (store.micSilent) return 'silent'
	return 'recording'
}

// Short chip labels so the bar fits a phone; the first time a problem shows, a toast says what to do.
const MIC_PROBLEM: Record<string, [label: string, aria: string, hint: string]> = {
	silent: ["Can't hear you", "We can't hear your microphone. Tap to recheck. Recording continues.", "<strong>We can't hear you.</strong> Check your mic, then tap the mic button."],
	blocked: ['Mic blocked', 'Microphone blocked, tap to retry. Replay continues.', '<strong>Mic blocked.</strong> Allow the mic for this site, then tap the mic button.'],
	unsupported: ['Mic blocked', 'Microphone unavailable, tap to retry. Replay continues.', '<strong>No mic here.</strong> Your screen still records.'],
	'not-found': ['No mic found', 'No microphone found, tap to retry. Replay continues.', '<strong>No mic found.</strong> Connect one, then tap the mic button.'],
	stopped: ['Mic stopped', 'Microphone stopped, tap to resume. Replay continues.', '<strong>Mic stopped.</strong> Tap the mic button to start it again.'],
}

export function renderIndicatorState(store: RecorderStore): void {
	const root = store.indicatorRoot
	if (!root) return
	const dot = root.querySelector('.dot')
	const mic = root.querySelector<HTMLButtonElement>('.mic')
	const micIcon = root.querySelector('.mic-icon')
	const micLabel = root.querySelector('.mic-label')
	const btn = root.querySelector<HTMLButtonElement>('.finish-btn')
	if (!(dot instanceof HTMLElement) || !mic || !(micIcon instanceof HTMLElement) || !(micLabel instanceof HTMLElement) || !btn) return

	dot.setAttribute('data-state', store.indicatorState)
	const chipState = micChipState(store)
	// The silent-mic warning reuses the failed treatment (amber, tappable retry), just different copy.
	mic.setAttribute('data-mic-state', chipState === 'inactive' || chipState === 'silent' ? 'none' : chipState === 'elsewhere' ? 'recording' : chipState)
	mic.removeAttribute('data-mic-fail')
	if (chipState === 'none') mic.setAttribute('data-mic-fail', store.micFailReason ?? 'blocked')

	// Finish-button copy is driven by the indicatorState (network / lifecycle).
	const finishCopy = { recording: 'Finish', 'no-audio': 'Finish', finishing: 'Saving', done: 'Done', error: 'Retry' }[store.indicatorState]
	btn.textContent = finishCopy
	btn.disabled = store.indicatorState === 'finishing' || store.indicatorState === 'done'

	// Mic chip copy + icon. Replay continues in all states; the chip only describes the audio track.
	const problem = chipState === 'silent' ? 'silent' : chipState === 'none' ? (store.micFailReason ?? 'blocked') : null
	const fixed = problem ? MIC_PROBLEM[problem] : undefined
	micIcon.innerHTML = fixed || chipState === 'muted' ? MIC_MUTED_ICON_SVG : MIC_ICON_SVG
	mic.setAttribute('aria-pressed', chipState === 'muted' ? 'true' : 'false')
	if (chipState === 'connecting' || chipState === 'inactive' || chipState === 'elsewhere') mic.setAttribute('tabindex', '-1')
	else mic.removeAttribute('tabindex')
	if (fixed && problem) {
		micLabel.textContent = fixed[0]
		mic.setAttribute('aria-label', fixed[1])
		// Once per problem until it clears, so a flapping mic doesn't spam toasts.
		if (mic.getAttribute('data-hinted') !== problem) {
			mic.setAttribute('data-hinted', problem)
			showHintToast(store, fixed[2], 6000)
		}
	} else {
		mic.removeAttribute('data-hinted')
		const [label, aria] =
			chipState === 'muted' ? ['Muted', 'Unmute microphone'] :
			chipState === 'connecting' ? ['Connecting', 'Connecting microphone'] :
			chipState === 'elsewhere' ? ['Other tab', 'Recording in your other tab. This tab takes over if it closes.'] :
			chipState === 'inactive' ? [store.indicatorState === 'finishing' ? 'Saving' : store.indicatorState === 'done' ? 'Saved' : 'Not saved', 'Recording stopped'] :
			['Recording', 'Mute microphone']
		micLabel.textContent = label
		mic.setAttribute('aria-label', aria)
	}
	renderStart(store)
	renderCard(store)
}

export function renderNotesCount(store: RecorderStore): void {
	const root = store.indicatorRoot
	if (!root) return
	const noteBtn = root.querySelector('.note-btn')
	const count = root.querySelector('.note-count')
	if (!(noteBtn instanceof HTMLElement) || !(count instanceof HTMLElement)) return
	const n = store.notes.length
	noteBtn.setAttribute('data-has-notes', n > 0 ? 'true' : 'false')
	count.textContent = n > 0 ? String(n) : ''
	count.hidden = n === 0
	noteBtn.setAttribute('aria-label', n > 0 ? `Add a timestamped note (${n} so far)` : 'Add a timestamped note')
}

export function showMuteToast(store: RecorderStore): void {
	if (store.muteToastShown) return
	store.muteToastShown = true
	showHintToast(store, '<strong>Mic off.</strong> Screen is still recording. Tap to unmute.', 3000)
}

// Amber-edged hint above the bar. Static copy only (never participant input): it goes in as HTML.
function showHintToast(store: RecorderStore, html: string, visibleMs: number): void {
	showToast(store, visibleMs, store.muteToastTimers, toast => {
		toast.className = 'toast'
		toast.innerHTML = html
	})
}

function showToast(store: RecorderStore, visibleMs: number, timers: number[], fill: (toast: HTMLElement) => void): void {
	const slot = store.indicatorRoot?.querySelector<HTMLElement>('.toast-slot')
	if (!slot) return
	slot.innerHTML = ''
	const toast = document.createElement('div')
	fill(toast)
	toast.setAttribute('role', 'status')
	slot.appendChild(toast)
	const outer = window.setTimeout(() => {
		if (!toast.isConnected) return
		toast.setAttribute('data-leaving', 'true')
		timers.push(window.setTimeout(() => { if (toast.isConnected) toast.remove() }, 260))
	}, visibleMs)
	timers.push(outer)
}

// Confirms recording picked back up after a hard navigation (e.g. an OAuth round-trip) or a mic restart. Shows
// once, then clears store.resumed so a later render can't re-fire it.
export function showResumedToast(store: RecorderStore): void {
	if (!store.resumed) return
	store.resumed = false
	// Only when the mic came back live: a "recording" pill while audio is dead would be a lie.
	if (!store.hasMicPermission || store.indicatorState === 'no-audio') return
	showRecordingToast(store, 'Recording resumed', 3200)
}

function showRecordingToast(store: RecorderStore, text: string, visibleMs: number): void {
	showToast(store, visibleMs, store.resumeToastTimers, toast => {
		toast.className = 'resume-toast'
		const dot = document.createElement('span')
		dot.className = 'dot'
		dot.setAttribute('aria-hidden', 'true')
		const label = document.createElement('span')
		label.textContent = text
		toast.appendChild(dot)
		toast.appendChild(label)
	})
}

export function openNotePopover(store: RecorderStore, onSave: (text: string) => void, onCancel: () => void): void {
	const root = store.indicatorRoot
	if (!root) return
	const pop = root.querySelector('.note-popover')
	const noteBtn = root.querySelector('.note-btn')
	if (!(pop instanceof HTMLElement) || !(noteBtn instanceof HTMLElement)) return

	store.notesPopoverOpen = true
	store.notePopoverAtMs = Date.now() - store.startedAt
	noteBtn.setAttribute('aria-expanded', 'true')

	pop.innerHTML = ''
	const head = el('div', 'note-head')
	head.innerHTML = `<span>Add a note</span>`

	const form = document.createElement('form')
	form.style.cssText = 'display:flex;flex-direction:column;gap:10px;margin:0;'
	form.noValidate = true

	const ta = document.createElement('textarea')
	ta.className = 'note-textarea'
	ta.placeholder = 'What just happened? Confusing? Surprising? Broken?'
	ta.rows = 3
	ta.setAttribute('aria-label', 'Note text')

	const actions = el('div', 'note-actions')
	const hint = el('span', 'hint')
	hint.innerHTML = '<kbd style="font-family:inherit">Cmd</kbd>+Enter to save'
	const group = el('div', 'group')
	const cancelBtn = document.createElement('button')
	cancelBtn.type = 'button'
	cancelBtn.className = 'btn btn-ghost'
	cancelBtn.textContent = 'Cancel'
	const saveBtn = document.createElement('button')
	saveBtn.type = 'submit'
	saveBtn.className = 'btn btn-primary'
	saveBtn.textContent = 'Save'
	group.append(cancelBtn, saveBtn)
	actions.append(hint, group)
	form.append(ta, actions)
	pop.append(head, form)
	pop.hidden = false

	const submit = (): void => {
		const text = ta.value.trim()
		if (!text) { onCancel(); return }
		onSave(text)
	}
	form.addEventListener('submit', e => { e.preventDefault(); submit() })
	cancelBtn.addEventListener('click', () => onCancel())
	ta.addEventListener('keydown', e => {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault()
			submit()
		} else if (e.key === 'Escape') {
			e.preventDefault()
			onCancel()
		}
	})

	// Autofocus on next frame so animation can finish without scroll jank.
	window.requestAnimationFrame(() => { ta.focus({ preventScroll: true }) })
}

export function closeNotePopover(store: RecorderStore): void {
	const root = store.indicatorRoot
	if (!root) return
	const pop = root.querySelector('.note-popover')
	const noteBtn = root.querySelector('.note-btn')
	if (pop instanceof HTMLElement) {
		pop.hidden = true
		pop.innerHTML = ''
	}
	if (noteBtn instanceof HTMLElement) noteBtn.setAttribute('aria-expanded', 'false')
	store.notesPopoverOpen = false
	store.notePopoverAtMs = null
}
