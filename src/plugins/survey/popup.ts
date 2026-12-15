// The question itself, loaded on the first ask(). Lives in the widget's shadow root so its theme applies.

import type { PluginContext } from '../../plugin'
import { POPUP_CSS } from './popup-css'

// What GET /api/surveys/:id returns. No `more` means the survey has no text question.
export interface PopupQuestion {
	question: string
	options: string[]
	more?: string
	placeholder?: string
	thanks: string
}

const HTML = `<style>${POPUP_CSS}</style><section class=sv part=survey role=dialog aria-labelledby=sv-q style=--sv-up:0px><div class=b><p id=sv-q role=status tabindex=-1></p><div class=g><form><input maxlength=500 enterkeyhint=send aria-labelledby=sv-q><button>Send</button></form></div></div><button class=x aria-label=Close>×`

/** Shows the question and returns a function that takes it away, or nothing when it cannot be shown. */
export function show(
	{ question, options, more, placeholder, thanks }: PopupQuestion,
	url: string,
	ctx: PluginContext,
): (() => void) | undefined {
	const root = document.querySelector('[data-usero-widget]')?.shadowRoot
	const vv = visualViewport
	// Never over another question, or over a running user test.
	if (!root || !vv || !options || root.querySelector('.sv') || document.querySelector('[data-usero-user-test]')) return

	const box = document.createElement('div')
	box.innerHTML = HTML
	// Every part is in HTML above, so the fallback is never used; it only spares a null check per part.
	const get = (selector: string): HTMLElement => box.querySelector<HTMLElement>(selector) ?? box
	const el = get('.sv')
	const scroll = get('.b')
	const title = get('p')
	const form = get('form')
	const x = get('.x')
	const input = box.querySelector('input')
	if (!input) return

	// One id per showing, so every POST below lands on the same response.
	const key = `${Math.random()}${Math.random()}`
	let order = 0
	let answer: string | undefined
	const send = async (): Promise<void> => {
		const start = ctx.getReplayStartMs?.()
		const body = JSON.stringify({
			key,
			order: order++,
			answer,
			text: input.value,
			environment: ctx.environment,
			sdkSessionId: ctx.getSdkSessionId?.(),
			anonymousId: ctx.getAnonymousId?.(),
			replayOffsetMs: start ? Date.now() - start : undefined,
			pageUrl: location.href,
		})
		// A plain string body needs no CORS preflight and keepalive outlives the tab, so a tap then a close still lands.
		for (const wait of [2000, 0]) {
			try {
				if ((await fetch(url, { method: 'POST', keepalive: true, body })).status < 500) return
			} catch {}
			await new Promise(resolve => setTimeout(resolve, wait))
		}
	}

	// ' a' while their answer is up and waiting for more.
	let step = ''
	let lift = 0
	let look = ''
	// Keeps the card inside what is visible: above the keyboard and any bar the page pins to the bottom, scrolling inside itself.
	const fit = (): void => {
		const { offsetTop, offsetLeft, width, height } = vv
		const floor = offsetTop + height
		// iOS measures points from the visible page, not the layout, while the keyboard has it pushed up.
		const skew = vv.pageTop - offsetTop - scrollY
		let end = floor
		for (const x of [0.06, 0.5, 0.94])
			for (const y of [2, 32])
				for (const node of document.elementsFromPoint(el.offsetLeft + el.offsetWidth * x, floor - y + skew)) {
					const bar = node.getBoundingClientRect()
					if (bar.height < 160 && /fix|stic/.test(getComputedStyle(node).position)) end = Math.min(end, bar.top - skew)
				}
		// Too little left above the bar: go over it, so the question can still be answered and closed.
		if (end < offsetTop + 90) end = floor
		const room = Math.max(56, end - offsetTop - 20)
		// Whole pixels, so a fraction never flips the card back and forth.
		lift = Math.max(0, Math.ceil(lift + el.offsetTop + el.offsetHeight + 12 - end))
		const css =
			`--sv-up:${lift}px;max-height:${room}px;` +
			// Zoomed in, the part of the page on screen is all there is.
			(vv.scale > 1.01 ? `margin:0;left:${offsetLeft + 8}px;width:${width - 16}px;` : '') +
			// Out of the way while the feedback panel is open.
			(root.querySelector('.fb-pnl--open') ? 'display:none' : '')
		const name = 'sv' + step + (room < 190 ? ' s' : '')
		// Written only when it changed, so a running session replay records nothing while nothing moves.
		if (look !== css + name) {
			look = css + name
			el.style.cssText = css
			el.className = name
		}
		if (root.activeElement === input) scroll.scrollTop = scroll.scrollHeight
	}

	// Events move the card (browsers fire scroll and resize once a frame at most); a slow timer catches bars that come and
	// go without one, and skips hidden tabs.
	const off = new AbortController()
	let leave: ReturnType<typeof setTimeout> | undefined
	const stay = (): void => clearTimeout(leave)
	const close = (): void => {
		stay()
		clearInterval(watch)
		off.abort()
		box.remove()
	}
	const say = (text: string, ms: number): void => {
		title.textContent = text
		stay()
		leave = setTimeout(close, ms)
		fit()
		title.focus()
	}
	const done = (): void => {
		send()
		step = ''
		form.parentElement?.remove()
		say(thanks, 1800)
	}

	options.map((option, i) => {
		const button = document.createElement('button')
		button.textContent = option
		button.onclick = () => {
			answer = option
			if (!more) return done()
			send()
			step = ' a'
			// Picked: the stylesheet ticks it and hides the rest.
			button.disabled = true
			say(more, 8000)
			// The last answer is the "something else".
			if (i > options.length - 2) input.focus()
		}
		form.before(button)
	})
	input.placeholder = placeholder ?? ''
	x.onclick = close
	el.onkeydown = e => {
		// Typing here must not trip the page's own keyboard shortcuts.
		e.stopPropagation()
		if (e.key === 'Escape') close()
	}
	input.onfocus = stay
	form.onsubmit = e => {
		e.preventDefault()
		if (input.value.trim()) done()
		else close()
	}

	// First in the widget, so Tab reaches the answers before the closed feedback panel.
	root.prepend(box)
	title.textContent = question
	for (const type of ['resize', 'scroll']) {
		vv.addEventListener(type, fit, off)
		addEventListener(type, fit, off)
	}
	const watch = setInterval(() => document.hidden || fit(), 1000)
	fit()
	// Room to scroll the end of the page clear of the card: a 1px square of ours (zero width would not count) placed below the page's end. Absolute, so it
	// is never a flex or grid item of the site's layout and the site's styles stay untouched.
	box.style.cssText = `position:absolute;width:1px;height:1px;top:${document.documentElement.scrollHeight + el.offsetHeight + 24}px`
	send()
	return close
}
