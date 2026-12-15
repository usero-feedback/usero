// One recorder per user-test session across tabs: a second tab waits while the first holds the mic, takes over
// when it lets go, and never reuses a chunk number. Every chunk carries its recorder id and wall-clock start.
//
// Run with: npm test (builds first; these import the built ESM from dist-test/).

import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

class MemoryStorage {
	#m = new Map()
	getItem(k) {
		return this.#m.has(k) ? this.#m.get(k) : null
	}
	setItem(k, v) {
		this.#m.set(k, String(v))
	}
	removeItem(k) {
		this.#m.delete(k)
	}
	clear() {
		this.#m.clear()
	}
}

class FakeTrack {
	readyState = 'live'
	muted = false
	enabled = true
	#listeners = new Map()
	addEventListener(type, fn) {
		this.#listeners.set(type, [...(this.#listeners.get(type) ?? []), fn])
	}
	removeEventListener(type, fn) {
		this.#listeners.set(type, (this.#listeners.get(type) ?? []).filter(f => f !== fn))
	}
	fire(type) {
		for (const fn of this.#listeners.get(type) ?? []) fn()
	}
	stop() {
		this.readyState = 'ended'
	}
}

class FakeStream {
	track = new FakeTrack()
	getAudioTracks() {
		return [this.track]
	}
	getTracks() {
		return [this.track]
	}
}

class FakeMediaRecorder {
	static isTypeSupported() {
		return true
	}
	state = 'inactive'
	#listeners = new Map()
	addEventListener(type, fn) {
		this.#listeners.set(type, [...(this.#listeners.get(type) ?? []), fn])
	}
	#emit(type, event) {
		for (const fn of this.#listeners.get(type) ?? []) fn(event)
	}
	start() {
		this.state = 'recording'
	}
	requestData() {
		if (this.state === 'inactive') throw new Error('InvalidStateError')
		this.#emit('dataavailable', { data: new Blob(['opus-bytes'], { type: 'audio/webm' }) })
	}
	stop() {
		if (this.state === 'inactive') return
		this.state = 'inactive'
		this.#emit('stop', {})
	}
}

// Same-origin Web Locks: one holder per name, a FIFO queue, ifAvailable and abort.
class FakeLocks {
	held = new Set()
	queues = new Map()
	async request(name, opts, cb) {
		if (this.held.has(name)) {
			if (opts.ifAvailable) return cb(null)
			await new Promise((resolve, reject) => {
				const queue = this.queues.get(name) ?? []
				const entry = { resolve }
				queue.push(entry)
				this.queues.set(name, queue)
				opts.signal?.addEventListener('abort', () => {
					this.queues.set(name, (this.queues.get(name) ?? []).filter(e => e !== entry))
					reject(new Error('AbortError'))
				})
			})
		}
		this.held.add(name)
		try {
			return await cb({ name })
		} finally {
			const next = (this.queues.get(name) ?? []).shift()
			if (next) next.resolve()
			else this.held.delete(name)
		}
	}
}

let gumCalls = 0
const beacons = []
const fetches = []
const localStorage = new MemoryStorage()

globalThis.window = { localStorage, MediaRecorder: FakeMediaRecorder, setTimeout, clearTimeout }
globalThis.MediaRecorder = FakeMediaRecorder
const nav = {
	locks: undefined,
	mediaDevices: {
		getUserMedia: async () => {
			gumCalls += 1
			return new FakeStream()
		},
	},
	sendBeacon: (url, blob) => {
		beacons.push({ url, blob })
		return true
	},
}
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: nav })
globalThis.fetch = async (url, init) => {
	fetches.push({ url, init })
	return { ok: true, status: 200, json: async () => ({}) }
}

const { __test__ } = await import('../dist-test/user-test.js')
const { micStart: startRecording, pauseFlow, finishFlow, onPageHidden, onPageVisible, micChipState, chunkUrl } = __test__

const logger = { info() {}, warn() {}, error() {}, debug() {} }
const ctx = { logger }
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms))
// The "other tab" state shows after 200 ms of waiting, so a quick grant never flashes it.
const WAIT_MS = 250

function makeStore(overrides = {}) {
	return {
		cancelled: false,
		slug: 'checkout',
		sessionId: 'sess1',
		clientId: 'client1',
		recorder: null,
		stream: null,
		chunkIndex: 0,
		uploadQueue: Promise.resolve(),
		pendingUploads: 0,
		startedAt: Date.now(),
		indicator: null,
		indicatorRoot: null,
		indicatorState: 'recording',
		startDialog: 'closed',
		card: 'none',
		options: { queryParam: 'usero_test', chunkSeconds: 5, apiUrl: 'https://usero.test', testerName: '', hideIndicator: true },
		tasks: [],
		hasMicPermission: false,
		micAcquiring: true,
		micFailReason: null,
		muted: false,
		mutedSinceMs: null,
		mutedSegments: [],
		micSilent: false,
		silenceMonitor: null,
		micWatcherCleanup: null,
		lastMicReacquireAt: 0,
		notes: [],
		finishFlowRan: false,
		sessionClosed: false,
		onSessionClosed: null,
		paused: false,
		unloading: false,
		hidden: false,
		hideFlushPending: false,
		resumed: false,
		sdkSessionId: null,
		audioStartedAt: null,
		replayStartedAt: null,
		freshStart: true,
		taskIndex: 0,
		lease: null,
		micElsewhere: false,
		recorderStopped: null,
		...overrides,
	}
}

// Every chunk sent, by index, with the recorder metadata on its URL.
function sentChunks() {
	return [...fetches.map(f => f.url), ...beacons.map(b => b.url)]
		.filter(url => url.includes('/chunk?'))
		.map(url => {
			const params = new URL(url).searchParams
			return { index: Number(params.get('index')), recorderId: params.get('recorderId'), recorderStartedAt: Number(params.get('recorderStartedAt')) }
		})
		.sort((a, b) => a.index - b.index)
}

beforeEach(() => {
	gumCalls = 0
	beacons.length = 0
	fetches.length = 0
	localStorage.clear()
	nav.locks = new FakeLocks()
})

test('chunk URLs carry the recorder id and its wall-clock start, and old callers get the bare URL', () => {
	assert.equal(chunkUrl('https://usero.io', 's1', 2), 'https://usero.io/api/user-test-sessions/s1/chunk?index=2')
	assert.equal(
		chunkUrl('https://usero.io', 's1', 2, { id: 'abc123', startedAt: 1765000000000 }),
		'https://usero.io/api/user-test-sessions/s1/chunk?index=2&recorderId=abc123&recorderStartedAt=1765000000000',
	)
})

test('each recorder start gets its own id, and a trailing chunk after a restart keeps its own leg', async () => {
	const store = makeStore()
	const before = Date.now()
	await startRecording(store, ctx)
	const first = store.recorder
	first.requestData()
	await startRecording(store, ctx)
	store.recorder.requestData()
	await store.uploadQueue
	const chunks = sentChunks()
	assert.deepEqual(chunks.map(c => c.index), [0, 1, 2])
	assert.equal(chunks[0].recorderId, chunks[1].recorderId, 'the trailing chunk of the first recorder')
	assert.notEqual(chunks[1].recorderId, chunks[2].recorderId)
	assert.match(chunks[0].recorderId, /^[a-z0-9]+$/)
	for (const c of chunks) assert.ok(c.recorderStartedAt >= before && c.recorderStartedAt <= Date.now())
	assert.ok(chunks[2].recorderStartedAt >= chunks[0].recorderStartedAt)
})

test('a second tab cannot start the mic while the first holds it, then takes over with the next chunk number', async () => {
	const tabA = makeStore()
	const tabB = makeStore()
	await startRecording(tabA, ctx)
	tabA.recorder.requestData()
	tabA.recorder.requestData()
	await tabA.uploadQueue

	const bStarted = startRecording(tabB, ctx)
	await tick(WAIT_MS)
	assert.equal(gumCalls, 1, 'tab B never asked for the mic')
	assert.equal(tabB.recorder, null)
	assert.equal(tabB.micElsewhere, true)
	assert.equal(micChipState(tabB), 'elsewhere')

	// Tab B's own writes never roll the shared pointer back.
	onPageHidden(tabB)
	assert.equal(JSON.parse(localStorage.getItem('usero:user-test:active-session')).nextChunkIndex, 2)

	pauseFlow(tabA)
	await bStarted
	assert.equal(gumCalls, 2)
	assert.equal(tabB.micElsewhere, false)
	assert.equal(tabB.recorder?.state, 'recording')
	tabB.recorder.requestData()
	await tabB.uploadQueue

	const chunks = sentChunks()
	assert.deepEqual(chunks.map(c => c.index), [0, 1, 2, 3], 'no chunk number used twice')
	assert.equal(new Set(chunks.slice(0, 3).map(c => c.recorderId)).size, 1)
	assert.notEqual(chunks[3].recorderId, chunks[0].recorderId)
})

test('finishing in the waiting tab gives up the wait without touching the mic', async () => {
	const tabA = makeStore()
	const tabB = makeStore()
	await startRecording(tabA, ctx)
	const bStarted = startRecording(tabB, ctx)
	await tick(WAIT_MS)
	await finishFlow(tabB, ctx, { showThanks: false })
	await bStarted
	assert.equal(tabB.recorder, null)
	assert.equal(tabB.micAcquiring, false)
	assert.equal(gumCalls, 1)
	assert.equal(tabA.recorder.state, 'recording', 'the recording tab carries on until the server closes the session')
})

test('a hidden holder whose mic the browser ended hands over, and waits to take it back', async () => {
	const tabA = makeStore()
	const tabB = makeStore()
	await startRecording(tabA, ctx)
	const bStarted = startRecording(tabB, ctx)
	await tick(WAIT_MS)
	onPageHidden(tabA)
	tabA.stream.track.fire('ended')
	await bStarted
	assert.equal(tabA.recorder, null)
	assert.equal(tabB.recorder?.state, 'recording')

	const aBack = onPageVisible(tabA, ctx)
	await tick(WAIT_MS)
	assert.equal(tabA.micElsewhere, true, 'tab A waits for tab B now')
	assert.equal(tabA.recorder, null)
	pauseFlow(tabB)
	await aBack
	assert.equal(tabA.recorder?.state, 'recording')
	const indexes = sentChunks().map(c => c.index)
	assert.equal(new Set(indexes).size, indexes.length)
})

test('without Web Locks a localStorage heartbeat holds the mic, and a takeover follows a release', async () => {
	nav.locks = undefined
	const tabA = makeStore()
	const tabB = makeStore()
	await startRecording(tabA, ctx)
	tabA.recorder.requestData()
	const bStarted = startRecording(tabB, ctx)
	await tick(WAIT_MS)
	assert.equal(gumCalls, 1)
	assert.equal(tabB.micElsewhere, true)
	pauseFlow(tabA)
	await bStarted
	assert.equal(tabB.recorder?.state, 'recording')
	tabB.recorder.requestData()
	await tabB.uploadQueue
	assert.deepEqual(sentChunks().map(c => c.index), [0, 1, 2])
})

test('without Web Locks a holder that stopped beating is taken over', async () => {
	nav.locks = undefined
	localStorage.setItem('usero:user-test:mic', `sess1 gone-tab ${Date.now() - 60_000}`)
	const tab = makeStore()
	await startRecording(tab, ctx)
	assert.equal(tab.recorder?.state, 'recording')
	assert.equal(tab.micElsewhere, false)
})
