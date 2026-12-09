// Fixes from a real phone test on bad reception (2026-12-08): Retry after a failed save re-runs finalise, the
// connection coming back retries on its own, done tasks reach the server, the status and task card says what
// matters now, and the bar lifts above the site's own fixed controls.
//
// Run with: npm test (builds first; these import the built ESM from dist/ and dist-test/).

import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const windowListeners = new Map()
globalThis.window = {
	localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
	setTimeout,
	clearTimeout,
	addEventListener: (type, fn) => windowListeners.set(type, fn),
	removeEventListener() {},
}

let fetchOk = false
const finaliseBodies = []
globalThis.fetch = async (url, init) => {
	if (!String(url).endsWith('/finalise')) return { ok: true, status: 200, json: async () => ({}) }
	finaliseBodies.push(JSON.parse(init.body))
	if (!fetchOk) throw new TypeError('Failed to fetch')
	return { ok: true, status: 200, json: async () => ({}) }
}

const { __test__ } = await import('../dist-test/user-test.js')
const { finishFlow } = __test__
const { cardView } = await import('../dist-test/user-test-card.js')
const { hostControlLift } = await import('../dist-test/user-test-placement.js')

const ctx = { logger: { info() {}, warn() {}, error() {}, debug() {} } }
const tasks = [{ id: 't1', prompt: 'Make a poster', sortOrder: 0 }, { id: 't2', prompt: 'Change the <b>words</b>', sortOrder: 1 }]
const actions = { finish() {}, finishNow() {}, nextTask() {}, toggleTasks() {} }

function makeStore(overrides = {}) {
	return {
		cancelled: false, slug: 's', sessionId: 'sess1', clientId: 'c1', recorder: null, stream: null, chunkIndex: 0,
		uploadQueue: Promise.resolve(), pendingUploads: 0, startedAt: Date.now() - 60_000, indicator: null, indicatorRoot: null,
		indicatorState: 'recording', options: { apiUrl: 'https://usero.test', hideIndicator: true }, tasks, survey: null,
		tasksPanelOpen: true, hasMicPermission: true, micAcquiring: false, micFailReason: null, muted: false, mutedSinceMs: null,
		mutedSegments: [], micSilent: false, silenceMonitor: null, micWatcherCleanup: null, notes: [], finishFlowRan: false,
		finishConfirmOpen: false, sessionClosed: false, freshStart: true, audioStartedAt: null, replayStartedAt: null,
		stoppedAt: null, taskIndex: 1, card: 'none', startDialog: 'closed', lastActiveAt: Date.now(), cardActions: actions, placementCleanup: null,
		...overrides,
	}
}

beforeEach(() => {
	fetchOk = false
	finaliseBodies.length = 0
	windowListeners.clear()
})

test('a failed save leaves Retry able to run finalise again, with the same duration', async () => {
	const store = makeStore()
	await finishFlow(store, ctx, { showThanks: false })
	assert.equal(store.indicatorState, 'error')
	assert.equal(store.finishFlowRan, false, 'the guard must re-arm or Retry does nothing')
	assert.equal(finaliseBodies.length, 3, 'one try plus two retries on a weak signal')
	fetchOk = true
	await finishFlow(store, ctx, { showThanks: false })
	assert.equal(store.indicatorState, 'done')
	assert.equal(finaliseBodies.length, 4)
	assert.equal(finaliseBodies[3].durationSeconds, finaliseBodies[0].durationSeconds)
})

test('the connection coming back retries the save on its own', async () => {
	const store = makeStore()
	await finishFlow(store, ctx, { showThanks: false })
	const online = windowListeners.get('online')
	assert.ok(online, 'listens for the connection coming back')
	fetchOk = true
	online()
	await new Promise(r => setTimeout(r, 20))
	assert.equal(store.indicatorState, 'done')
})

test('tasks marked done are sent with the first finalise', async () => {
	fetchOk = true
	const store = makeStore({ taskIndex: 1 })
	await finishFlow(store, ctx, { showThanks: false })
	assert.deepEqual(finaliseBodies[0].completedTaskIds, ['t1'])
})

test('card: big connecting state, then a clear live state', () => {
	assert.equal(cardView(makeStore({ card: 'connecting' })).title, 'Connecting your mic')
	const live = cardView(makeStore({ card: 'live' }))
	assert.equal(live.title, "You're live")
	assert.match(live.sub, /Start talking/)
})

test('card: the current task shows in place with a way to move on, prompts escaped', () => {
	const view = cardView(makeStore({ taskIndex: 1 }))
	assert.equal(view.kind, 'task')
	assert.equal(view.kicker, 'Task 2 of 2')
	assert.equal(view.title, 'Change the &#60;b&#62;words&#60;/b&#62;')
	assert.deepEqual(view.actions.map(a => a[0]), ['Hide', 'Done'])
	assert.deepEqual(cardView(makeStore({ taskIndex: 0 })).actions.map(a => a[0]), ['Hide', 'Done, next task'])
	assert.equal(cardView(makeStore({ taskIndex: 2 })).kind, 'alldone')
	assert.equal(cardView(makeStore({ tasksPanelOpen: false })), null)
})

test('card: Finish stops at once and says so; a failed save asks for Retry', () => {
	assert.equal(cardView(makeStore({ indicatorState: 'finishing' })).title, 'Recording stopped')
	const failed = cardView(makeStore({ indicatorState: 'error', stoppedAt: Date.now() }))
	assert.equal(failed.title, 'Not saved yet')
	assert.deepEqual(failed.actions.map(a => a[0]), ['Retry'])
	assert.equal(cardView(makeStore({ indicatorState: 'done' })), null)
	assert.equal(cardView(makeStore({ finishConfirmOpen: true })), null)
})

test('card: stays out of the way while the start dialog is up', () => {
	assert.equal(cardView(makeStore({ startDialog: 'open' })), null)
	assert.equal(cardView(makeStore({ startDialog: 'slow' })), null)
	assert.equal(cardView(makeStore({ startDialog: 'closed' })).kind, 'task')
})

test('placement: lifts the bar above a fixed host button, ignores scrolling content', () => {
	const host = { tag: 'host' }
	const fixedBar = { tag: 'nav', parentElement: null, getBoundingClientRect: () => ({ top: 780, height: 64 }) }
	const back = { tag: 'button', parentElement: fixedBar, closest: () => back }
	const card = { tag: 'a', parentElement: null, closest: () => card }
	const styles = new Map([[back, 'static'], [fixedBar, 'fixed'], [card, 'static']])
	globalThis.getComputedStyle = node => ({ position: styles.get(node) ?? 'static' })
	globalThis.document = { body: {}, elementsFromPoint: () => [host, back] }
	const bar = { top: 784, bottom: 828, left: 16, width: 358 }
	assert.equal(hostControlLift(bar, 0, host, 844), 828 - 780 + 8)
	// Measured from the unlifted spot, so once lifted it holds steady.
	assert.equal(hostControlLift({ ...bar, top: bar.top - 56, bottom: bar.bottom - 56 }, 56, host, 844), 56)
	globalThis.document = { body: {}, elementsFromPoint: () => [host, card] }
	assert.equal(hostControlLift(bar, 0, host, 844), 0)
	// A full-screen fixed app shell scrolls its own content: a link passing under the bar must not lift it mid-screen.
	const shell = { tag: 'div', parentElement: null, getBoundingClientRect: () => ({ top: 0, height: 844 }) }
	const link = { tag: 'a', parentElement: shell, closest: () => link }
	styles.set(shell, 'fixed')
	globalThis.document = { body: {}, elementsFromPoint: () => [host, link] }
	assert.equal(hostControlLift(bar, 0, host, 844), 0)
})
