// The start dialog gates a new test until the mic is live: connecting, a way out when it hangs or the mic fails, then
// "You're live" with a Start tap. A tester nearly talked before the mic was on when this was a small card.
//
// Run with: npm test (builds first; imports dist-test/).

import { test } from 'node:test'
import assert from 'node:assert/strict'

const timers = []
globalThis.window = {
	setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length },
	clearTimeout() {},
	location: { reload() { window.reloaded = (window.reloaded ?? 0) + 1 } },
}

const { startView, openStart } = await import('../dist-test/user-test-start.js')

function makeStore(overrides = {}) {
	return {
		cancelled: false, sessionId: null, indicatorRoot: null, indicatorState: 'recording', hasMicPermission: false,
		micAcquiring: true, micFailReason: null, card: 'none', startDialog: 'open', freshStart: true, tasks: [], tasksPanelOpen: true,
		finishConfirmOpen: false, cardActions: { retryMic() { this.retried = true } },
		...overrides,
	}
}
const labels = view => view.actions.map(a => a[0])
const tap = (view, label) => view.actions.find(a => a[0] === label)[2]()

test('closed, finishing or done: no dialog', () => {
	assert.equal(startView(makeStore({ startDialog: 'closed' })), null)
	assert.equal(startView(makeStore({ indicatorState: 'finishing' })), null)
	assert.equal(startView(makeStore({ indicatorState: 'done' })), null)
})

test('connecting: says wait, offers nothing to tap yet', () => {
	const view = startView(makeStore())
	assert.equal(view.kind, 'connecting')
	assert.equal(view.title, 'Connecting your mic')
	assert.match(view.sub, /Wait a moment before you start talking/)
	assert.deepEqual(view.actions, [])
})

test('slow after 10 s: a way out, and carrying on keeps the small card', () => {
	const store = makeStore()
	timers.length = 0
	openStart(store)
	const slow = timers.find(t => t.ms === 10_000)
	assert.ok(slow, 'arms the slow timer')
	slow.fn()
	assert.equal(store.startDialog, 'slow')
	const view = startView(store)
	assert.equal(view.title, 'Still connecting')
	assert.deepEqual(labels(view), ['Carry on', 'Try again'])
	tap(view, 'Try again')
	assert.equal(window.reloaded, 1, 'Try again reloads, which re-runs the start')
	tap(view, 'Carry on')
	assert.equal(store.startDialog, 'closed')
	assert.equal(store.card, 'connecting')
})

test('the slow timer leaves a live or failed mic alone', () => {
	const store = makeStore()
	timers.length = 0
	openStart(store)
	store.micAcquiring = false
	store.hasMicPermission = true
	timers.find(t => t.ms === 10_000).fn()
	assert.equal(store.startDialog, 'open')
	assert.equal(startView(store).kind, 'live')
})

test('mic blocked or missing: says what to do, Try again re-asks for the mic, Carry on closes', () => {
	const store = makeStore({ micAcquiring: false, micFailReason: 'blocked' })
	const view = startView(store)
	assert.equal(view.kind, 'mic')
	assert.equal(view.title, 'Mic blocked')
	assert.match(view.sub, /Your screen still records/)
	assert.deepEqual(labels(view), ['Carry on', 'Try again'])
	tap(view, 'Try again')
	assert.equal(store.cardActions.retried, true)
	tap(view, 'Carry on')
	assert.equal(store.startDialog, 'closed')
	assert.equal(startView(makeStore({ micAcquiring: false, micFailReason: 'not-found' })).title, 'No mic found')
	assert.equal(startView(makeStore({ micAcquiring: false, freshStart: false })), null, 'a later page leaves it to the chip')
})

test('session could not start: Close or Try again', () => {
	const view = startView(makeStore({ indicatorState: 'error' }))
	assert.equal(view.kind, 'failed')
	assert.deepEqual(labels(view), ['Close', 'Try again'])
})

test('live: "You\'re live" with one Start button that closes the dialog', () => {
	const store = makeStore({ micAcquiring: false, hasMicPermission: true })
	const view = startView(store)
	assert.equal(view.title, "You're live")
	assert.match(view.sub, /Start talking/)
	assert.deepEqual(labels(view), ['Start'])
	tap(view, 'Start')
	assert.equal(store.startDialog, 'closed')
	assert.equal(startView(store), null)
})
