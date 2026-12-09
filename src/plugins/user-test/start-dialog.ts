// The start dialog: a modal over the page from the first frame of a new test until the mic is live and the tester taps
// Start, so nobody talks before recording. Resumed legs (mic already went live once) keep the small card instead.

import { type Action, appendButtons, renderCard } from './card'
import { MIC_ICON_SVG, MIC_MUTED_ICON_SVG, type RecorderStore } from './shared'

export interface StartView {
	kind: 'connecting' | 'slow' | 'mic' | 'failed' | 'live'
	title: string
	sub: string
	// The first is the way out (Escape runs it), the last takes focus.
	actions: Action[]
}

const SLOW_MS = 10_000
const SIGNAL = 'Check your signal, then try again.'

const MIC_FAIL: Record<NonNullable<RecorderStore['micFailReason']>, [title: string, sub: string]> = {
	blocked: ['Mic blocked', 'Allow the mic for this site, then tap Try again.'],
	'not-found': ['No mic found', 'Connect one, then tap Try again.'],
	stopped: ['Mic not starting', 'Close other apps using the mic, then tap Try again.'],
	unsupported: ['No mic in this browser', 'You can still carry on.'],
}

export function startView(store: RecorderStore): StartView | null {
	const state = store.indicatorState
	if (store.startDialog === 'closed' || state === 'finishing' || state === 'done') return null
	const close = (): void => closeStart(store)
	const reload: Action = ['Try again', 'btn-primary', () => window.location.reload()]
	if (state === 'error') return { kind: 'failed', title: "Couldn't start the test", sub: SIGNAL, actions: [['Close', '', close], reload] }
	if (store.hasMicPermission) {
		return { kind: 'live', title: "You're live", sub: 'Start talking. Say what you think as you go.', actions: [['Start', 'btn-primary', close]] }
	}
	if (!store.micAcquiring) {
		// Said once on the first page; a later page leaves it to the chip, not a dialog per page.
		if (!store.freshStart) return null
		const [title, sub] = MIC_FAIL[store.micFailReason ?? 'blocked']
		const retry: Action = ['Try again', 'btn-primary', () => store.cardActions?.retryMic()]
		return { kind: 'mic', title, sub: `${sub} Your screen still records.`, actions: [['Carry on', '', close], retry] }
	}
	if (store.startDialog === 'slow') {
		// Carrying on keeps the small card, which turns into "You're live" when the mic is.
		return { kind: 'slow', title: 'Still connecting', sub: SIGNAL, actions: [['Carry on', '', () => { store.card = 'connecting'; close() }], reload] }
	}
	return { kind: 'connecting', title: 'Connecting your mic', sub: 'Wait a moment before you start talking.', actions: [] }
}

export function openStart(store: RecorderStore): void {
	store.startDialog = 'open'
	renderStart(store)
	window.setTimeout(() => {
		if (store.cancelled || store.startDialog !== 'open' || !store.micAcquiring || store.indicatorState === 'error') return
		store.startDialog = 'slow'
		renderStart(store)
	}, SLOW_MS)
}

export function closeStart(store: RecorderStore): void {
	store.startDialog = 'closed'
	renderStart(store)
	renderCard(store)
}

export function renderStart(store: RecorderStore): void {
	const root = store.indicatorRoot
	if (!root) return
	const view = startView(store)
	let scrim = root.querySelector<HTMLElement>('.scrim')
	if (!view) {
		// The dialog opens as the page loads, so there is no earlier focus to give back.
		store.startDialog = 'closed'
		if (scrim) scrim.hidden = true
		return
	}
	if (!scrim) {
		scrim = document.createElement('div')
		scrim.className = 'scrim'
		scrim.innerHTML =
			'<div class="start" role="dialog" aria-modal="true" aria-labelledby="usero-start-t" aria-describedby="usero-start-s" tabindex="-1">' +
			'<span class="orb" aria-hidden="true"></span><div class="txt" aria-live="polite"></div><div class="acts"></div></div>'
		root.appendChild(scrim)
	}
	const box = scrim.querySelector<HTMLElement>('.start')
	const orb = scrim.querySelector<HTMLElement>('.orb')
	const txt = scrim.querySelector<HTMLElement>('.txt')
	const acts = scrim.querySelector<HTMLElement>('.acts')
	if (!box || !orb || !txt || !acts) return
	// Same state: leave the DOM alone so focus doesn't jump.
	const key = `${view.kind}|${view.title}`
	if (box.getAttribute('data-key') === key) return
	box.setAttribute('data-key', key)
	box.setAttribute('data-kind', view.kind)
	orb.innerHTML = view.kind === 'live' ? '<i></i>' : view.kind === 'failed' ? '!' : view.kind === 'mic' ? MIC_MUTED_ICON_SVG : MIC_ICON_SVG
	// Static copy only, never tester input.
	txt.innerHTML = `<h2 id="usero-start-t">${view.title}</h2><p id="usero-start-s">${view.sub}</p>`
	// No buttons yet: the slot they will fill carries the quieter hint.
	acts.innerHTML = view.actions.length ? '' : '<p class="note">If your browser asks, allow the mic.</p>'
	appendButtons(acts, view.actions)
	// A gate, not a hint: Tab stays inside, Escape takes the way out when there is one.
	box.onkeydown = e => {
		const btns = Array.from(acts.querySelectorAll('button'))
		if (e.key === 'Escape') btns[0]?.click()
		if (e.key !== 'Tab') return
		e.preventDefault()
		const at = btns.findIndex(b => b === root.activeElement)
		btns[(at + (e.shiftKey ? btns.length - 1 : 1)) % btns.length]?.focus()
	}
	;(acts.querySelector<HTMLElement>('button:last-child') ?? box).focus({ preventScroll: true })
}
