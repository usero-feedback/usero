// Keeps the recorder out of the tester's way while it runs: lifts the bar above the site's own fixed bottom controls
// (a sticky Back / Continue bar), hides the feedback widget's side tab, and nudges after a long idle stretch.

import { renderCard } from './card'
import { IDLE_FINISH_MS, IDLE_NUDGE_MS, type RecorderStore } from './shared'

const INTERACTIVE = 'a[href],button,input,select,textarea,label,summary,[role="button"],[role="link"],[role="tab"],[onclick]'

function fixedBox(node: Element): Element | null {
	for (let cur: Element | null = node; cur && cur !== document.body; cur = cur.parentElement) {
		const position = getComputedStyle(cur).position
		if (position === 'fixed' || position === 'sticky') return cur
	}
	return null
}

// How far to lift the bar so it clears a fixed or sticky host control it would sit on. Measured from where the
// bar would be with no lift, so the answer is stable once lifted. Scrollable content is left alone: it can move.
export function hostControlLift(bar: DOMRect, currentLift: number, host: Element, viewportHeight: number): number {
	const top = bar.top + currentLift
	const bottom = bar.bottom + currentLift
	let lift = 0
	for (const fx of [0.08, 0.3, 0.5, 0.7, 0.92]) {
		for (const fy of [0.2, 0.8]) {
			const under = document.elementsFromPoint(bar.left + bar.width * fx, top + (bottom - top) * fy).find(n => n !== host)
			if (!under?.closest(INTERACTIVE)) continue
			const rect = fixedBox(under)?.getBoundingClientRect()
			// A fixed app shell or modal holds scrolling content, not a bottom bar: lifting over it would park the bar mid-screen.
			if (rect && rect.height < viewportHeight * 0.4) lift = Math.max(lift, bottom - rect.top + 8)
		}
	}
	return Math.round(Math.min(lift, viewportHeight * 0.45))
}

export function watchPlacement(store: RecorderStore, onIdleFinish: () => void): () => void {
	const style = document.createElement('style')
	style.textContent = '[data-usero-widget]::part(launcher){display:none!important}'
	document.head.appendChild(style)

	const place = (): void => {
		const anchor = store.indicatorRoot?.querySelector<HTMLElement>('.anchor')
		const bar = anchor?.querySelector('.bar')
		const host = store.indicator
		if (!anchor || !bar || !host || document.hidden || anchor.getAttribute('data-keyboard-open') === 'true') return
		const current = Number.parseFloat(anchor.style.getPropertyValue('--host-inset')) || 0
		const lift = hostControlLift(bar.getBoundingClientRect(), current, host, window.innerHeight)
		if (lift !== current) anchor.style.setProperty('--host-inset', `${lift}px`)
	}

	const idle = (): void => {
		// A tab waiting on the mic can't hear the tester talking in the other one, so it never calls them idle.
		if (document.hidden || store.micElsewhere || (store.indicatorState !== 'recording' && store.indicatorState !== 'no-audio')) return
		const quiet = Date.now() - store.lastActiveAt
		if (quiet >= IDLE_FINISH_MS) return onIdleFinish()
		if (quiet >= IDLE_NUDGE_MS && store.card === 'none' && !store.finishConfirmOpen) {
			store.card = 'nudge'
			renderCard(store)
		}
	}

	let frame = 0
	const schedule = (): void => {
		if (frame === 0) frame = window.requestAnimationFrame(() => { frame = 0; place() })
	}
	const active = (): void => { store.lastActiveAt = Date.now() }
	const onScroll = (): void => { active(); schedule() }
	const opts = { capture: true, passive: true }
	for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, active, opts)
	window.addEventListener('scroll', onScroll, opts)
	window.addEventListener('resize', schedule)
	// Time in another tab or app is not idleness on this page.
	document.addEventListener('visibilitychange', active)
	// Host UI changes between steps without a scroll or resize, so re-check on a slow tick.
	const tick = window.setInterval(() => { place(); idle() }, 1000)
	schedule()

	return (): void => {
		style.remove()
		for (const type of ['pointerdown', 'keydown']) window.removeEventListener(type, active, opts)
		window.removeEventListener('scroll', onScroll, opts)
		window.removeEventListener('resize', schedule)
		document.removeEventListener('visibilitychange', active)
		window.clearInterval(tick)
		if (frame !== 0) window.cancelAnimationFrame(frame)
	}
}
