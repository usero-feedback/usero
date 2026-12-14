// Draft preservation: the widget must not wipe in-progress form state when
// the panel closes or the widget is destroyed and re-inited by its host.
// Regression test for the "modal just closes sometimes and I lose the text
// in it" report: open() used to reset rating/comment/screenshots, so any
// accidental close (stray Escape, backdrop tap, host re-render remounting
// the React wrapper) irrecoverably destroyed the draft.
//
// Run with: node --test tests/widget-draft.test.mjs
//
// Same no-jsdom approach as plugin-contract.test.mjs, but the fake elements
// here memoize querySelector results and record event listeners so the test
// can drive the comment textarea's input handler and the form's submit
// handler through the widget's real wiring.

import { test } from 'node:test'
import assert from 'node:assert/strict'

const createdElements = []

function fakeElement(tag) {
	const listeners = new Map()
	const queried = new Map()
	const el = {
		tagName: tag,
		style: { cssText: '', background: '', backgroundColor: '', borderLeft: '', borderRight: '', display: '', color: '', opacity: '' },
		className: '',
		innerHTML: '',
		textContent: '',
		value: '',
		checked: false,
		disabled: false,
		dataset: {},
		files: null,
		type: '',
		classList: { toggle: () => {} },
		setAttribute: () => {},
		removeAttribute: () => {},
		getAttribute: () => null,
		appendChild: () => {},
		removeChild: () => {},
		remove: () => {},
		focus: () => {},
		click: () => {},
		addEventListener: (type, handler) => {
			const arr = listeners.get(type) ?? []
			arr.push(handler)
			listeners.set(type, arr)
		},
		removeEventListener: () => {},
		// renderPanel re-queries the same selectors after every render();
		// memoizing per selector keeps the fake stable so listeners attach
		// to one element the test can later drive.
		querySelector: selector => {
			if (!queried.has(selector)) queried.set(selector, fakeElement('queried'))
			return queried.get(selector)
		},
		querySelectorAll: () => [],
		attachShadow: () => fakeElement('shadow-root'),
		// Test hook: fire the most recently attached handler for an event
		// type (re-renders re-attach; the latest closure is the live one).
		fire: (type, event = {}) => {
			const arr = listeners.get(type)
			if (!arr || arr.length === 0) throw new Error(`no ${type} listener attached`)
			return arr[arr.length - 1](event)
		},
	}
	createdElements.push(el)
	return el
}

globalThis.window = globalThis
globalThis.document = {
	createElement: tag => fakeElement(tag),
	body: { appendChild: () => {}, removeChild: () => {} },
	title: 'Draft Test Page',
	referrer: '',
	visibilityState: 'visible',
	addEventListener: () => {},
	removeEventListener: () => {},
}
globalThis.location = { href: 'https://test.example/drafts' }
globalThis.matchMedia = () => ({
	matches: false,
	addEventListener: () => {},
	removeEventListener: () => {},
})
globalThis.localStorage = {
	getItem: () => null,
	setItem: () => {},
	removeItem: () => {},
}
globalThis.sessionStorage = globalThis.localStorage
globalThis.requestAnimationFrame = cb => {
	cb(0)
	return 0
}

const feedbackPosts = []
globalThis.fetch = async (url, init = {}) => {
	const u = String(url)
	if (u.endsWith('/api/feedback')) {
		feedbackPosts.push(JSON.parse(init.body))
		return new Response(JSON.stringify({ success: true, message: 'ok' }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' },
		})
	}
	if (u.endsWith('/api/screenshots')) {
		// The real server returns a path relative to the API, not a full URL.
		const screenshot = { fileName: 'shot.png', url: '/api/screenshots/c/shot.png', fileSize: 4, mimeType: 'image/png' }
		return new Response(JSON.stringify({ success: true, screenshot }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' },
		})
	}
	return new Response(JSON.stringify({ success: true, accepted: true }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' },
	})
}

const { initUseroFeedbackWidget } = await import('../dist/vanilla.js')

// The widget creates its host div first, then style/button/backdrop/panel
// inside the shadow root. The panel is the element whose innerHTML carries
// the form markup, so find it by content after open().
function findPanel() {
	const panel = createdElements.find(el => el.innerHTML.includes('data-role="form"'))
	assert.ok(panel, 'expected a rendered panel element')
	return panel
}

function typeComment(panel, text) {
	const textarea = panel.querySelector('textarea[data-role="comment"]')
	textarea.value = text
	textarea.fire('input')
}

const DRAFT_TEXT = 'important half-written feedback'

test('draft survives close and reopen', () => {
	createdElements.length = 0
	const handle = initUseroFeedbackWidget({ clientId: 'client_draft_reopen' })
	handle.open()
	const panel = findPanel()
	typeComment(panel, DRAFT_TEXT)

	handle.close()
	handle.open()

	assert.ok(
		panel.innerHTML.includes(DRAFT_TEXT),
		'reopened panel should still contain the typed comment',
	)
	handle.destroy()
})

test('draft survives destroy and re-init, then submits the preserved text', async () => {
	createdElements.length = 0
	const first = initUseroFeedbackWidget({ clientId: 'client_draft_reinit' })
	first.open()
	typeComment(findPanel(), DRAFT_TEXT)

	// Host re-render: React wrapper unmounts (destroy) and mounts a fresh
	// widget for the same clientId.
	first.destroy()
	createdElements.length = 0

	const second = initUseroFeedbackWidget({ clientId: 'client_draft_reinit' })
	second.open()
	const panel = findPanel()
	assert.ok(
		panel.innerHTML.includes(DRAFT_TEXT),
		're-inited panel should restore the draft comment',
	)

	const form = panel.querySelector('form[data-role="form"]')
	form.fire('submit', { preventDefault: () => {} })
	// submitForm is async; let the stubbed fetch settle.
	await new Promise(resolve => setTimeout(resolve, 0))

	const post = feedbackPosts.at(-1)
	assert.ok(post, 'expected a POST to /api/feedback')
	assert.equal(post.comment, DRAFT_TEXT)
	assert.equal(post.clientId, 'client_draft_reinit')
	second.destroy()
})

test('a host remount reopens the panel onto the draft', () => {
	createdElements.length = 0
	const first = initUseroFeedbackWidget({ clientId: 'client_draft_remount_open' })
	first.open()
	typeComment(findPanel(), DRAFT_TEXT)

	first.destroy()
	createdElements.length = 0

	// No open() call: the panel was open when the host tore the widget down,
	// so it must come back open rather than leaving the user staring at a
	// closed launcher wondering where their text went.
	const second = initUseroFeedbackWidget({ clientId: 'client_draft_remount_open' })
	const panel = findPanel()
	assert.ok(
		panel.className.includes('fb-pnl--open'),
		'panel should render open after a remount mid-draft',
	)
	assert.ok(
		panel.innerHTML.includes(DRAFT_TEXT),
		'reopened panel should still contain the typed comment',
	)
	second.destroy()
})

test('a panel the user closed stays closed after a remount', () => {
	createdElements.length = 0
	const first = initUseroFeedbackWidget({ clientId: 'client_draft_remount_closed' })
	first.open()
	typeComment(findPanel(), DRAFT_TEXT)
	first.close()
	first.destroy()
	createdElements.length = 0

	const second = initUseroFeedbackWidget({ clientId: 'client_draft_remount_closed' })
	const panel = findPanel()
	assert.ok(
		panel.className.includes('fb-pnl--closed'),
		'a deliberate dismiss must not be undone by a remount',
	)
	assert.ok(
		panel.innerHTML.includes(DRAFT_TEXT),
		'the draft text should still be waiting when reopened',
	)
	second.destroy()
})

test('successful submit clears the draft for the next session', () => {
	// The previous test submitted successfully, so a fresh widget for the
	// same clientId must start empty.
	createdElements.length = 0
	const handle = initUseroFeedbackWidget({ clientId: 'client_draft_reinit' })
	handle.open()
	const panel = findPanel()
	assert.ok(
		!panel.innerHTML.includes(DRAFT_TEXT),
		'draft must be cleared after a successful submit',
	)
	handle.destroy()
})

// Settles the stubbed fetch chain without relying on setTimeout (mocked below).
async function settle() {
	for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
}

function submit(panel) {
	panel.querySelector('form[data-role="form"]').fire('submit', { preventDefault: () => {} })
}

test('a successful send swaps the form for the sent state, then closes after 2 s', async t => {
	t.mock.timers.enable({ apis: ['setTimeout'] })
	globalThis.document.querySelector = () => null
	createdElements.length = 0
	const handle = initUseroFeedbackWidget({ clientId: 'client_sent_state' })
	handle.open()
	const panel = findPanel()
	typeComment(panel, 'the export button does nothing')
	submit(panel)
	await settle()

	assert.match(panel.innerHTML, /Thanks, it's sent/)
	assert.ok(!panel.innerHTML.includes('data-role="form"'), 'the form is replaced, not shown under a pill')
	t.mock.timers.tick(1999)
	assert.ok(panel.className.includes('fb-pnl--open'), 'still open just before 2 s')
	t.mock.timers.tick(1)
	assert.ok(panel.className.includes('fb-pnl--closed'), 'closed at 2 s')

	handle.open()
	assert.ok(panel.innerHTML.includes('data-role="form"'), 'reopening starts a fresh form')
	handle.destroy()
})

test('the sent check shows at once, with no draw-in animation', async () => {
	const { readFile } = await import('node:fs/promises')
	const bundle = await readFile(new URL('../dist/vanilla.js', import.meta.url), 'utf8')
	const rules = bundle.match(/\.fb-(sent|chk)[^{]*\{[^}]*\}/g) ?? []
	assert.ok(rules.length > 0, 'sent state rules are in the bundle')
	for (const rule of rules) assert.doesNotMatch(rule, /animation|transition/, rule)
})

test('the sent state never closes under the Ask first prompt', async t => {
	t.mock.timers.enable({ apis: ['setTimeout'] })
	let promptShowing = true
	globalThis.document.querySelector = selector =>
		promptShowing && selector === '[data-usero-session-context-consent]' ? {} : null
	createdElements.length = 0
	const handle = initUseroFeedbackWidget({ clientId: 'client_sent_ask_first' })
	handle.open()
	const panel = findPanel()
	typeComment(panel, 'checkout total is wrong')
	submit(panel)
	await settle()

	t.mock.timers.tick(5000)
	assert.ok(panel.className.includes('fb-pnl--open'), 'waits while the prompt is up')
	promptShowing = false
	t.mock.timers.tick(500)
	assert.ok(panel.className.includes('fb-pnl--closed'), 'closes once the prompt is answered')
	handle.destroy()
	delete globalThis.document.querySelector
})

test('an attached screenshot previews from the API origin, not the host page', async () => {
	createdElements.length = 0
	const handle = initUseroFeedbackWidget({ clientId: 'client_shot_preview', baseUrl: 'https://feedback.example' })
	handle.open()
	const panel = findPanel()
	const input = panel.querySelector('input[data-role="screenshot-input"]')
	input.files = [new File(['png!'], 'shot.png', { type: 'image/png' })]
	input.fire('change')
	await settle()

	const extras = panel.querySelector('.fb-up')
	assert.match(extras.innerHTML, /src="https:\/\/feedback\.example\/api\/screenshots\/c\/shot\.png"/)
	handle.destroy()
})
