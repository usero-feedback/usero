// The user-test entry ships to every page, so it must not load the recorder chunk unless a test is running.
// Run with: node --test tests/user-test-lazy.test.mjs (after npm run build)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as nodeModule from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const distDir = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
const entrySource = await readFile(resolve(distDir, 'plugins/user-test.js'), 'utf8')
const lazySpecifier = /\bimport\(\s*(?:\/\*[^*]*\*\/\s*)?['"](\.{1,2}\/[^'"]+)['"]\s*\)/.exec(entrySource)?.[1]
const lazyFile = lazySpecifier ? resolve(distDir, 'plugins', lazySpecifier) : ''

// Every module this process loads, so the tests can prove the recorder chunk never arrives.
const loaded = []
nodeModule.registerHooks?.({
	load(url, context, nextLoad) {
		loaded.push(url)
		return nextLoad(url, context)
	},
})
const lazyLoaded = () => loaded.some(url => url.startsWith('file:') && fileURLToPath(url) === lazyFile)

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
}
const ACTIVE_KEY = 'usero:user-test:active-session'
const localStorage = new MemoryStorage()
const location = { search: '' }
const noop = () => {}
globalThis.window = {
	localStorage,
	sessionStorage: new MemoryStorage(),
	location,
	addEventListener: noop,
	removeEventListener: noop,
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id),
}
globalThis.document = { visibilityState: 'visible', addEventListener: noop, removeEventListener: noop }
const fetchCalls = []
globalThis.fetch = async url => {
	fetchCalls.push(String(url))
	return { ok: false, status: 500, json: async () => ({}) }
}

const { userTest } = await import('../dist/plugins/user-test.js')

const reseats = []
const ctx = {
	clientId: 'c1',
	baseUrl: 'https://api.example.test',
	getStore: () => undefined,
	setStore: noop,
	logger: { debug: noop, info: noop, warn: noop, error: noop },
	reseatSdkSessionId: id => reseats.push(id),
}
const options = { hideIndicator: true, apiUrl: 'https://api.example.test' }
const settle = () => new Promise(r => setTimeout(r, 20))

test('the entry reaches the recorder only through a dynamic import', () => {
	assert.ok(lazySpecifier, 'entry has a dynamic import of the recorder chunk')
	assert.doesNotMatch(entrySource, /MediaRecorder|data-usero-user-test|attachShadow/)
})

test('no test running: onInit loads nothing and calls nothing', { skip: !nodeModule.registerHooks && 'needs module.registerHooks' }, async () => {
	location.search = '?utm_source=ad'
	assert.equal(userTest().onInit(ctx), undefined)
	await settle()
	assert.equal(lazyLoaded(), false)
	assert.equal(fetchCalls.length, 0)
})

test('a stale stored session is cleared without loading the recorder', { skip: !nodeModule.registerHooks && 'needs module.registerHooks' }, async () => {
	location.search = ''
	localStorage.setItem(ACTIVE_KEY, JSON.stringify({ slug: 'old', sessionId: 's1', nextChunkIndex: 2, startedAt: Date.now() - 3 * 60 * 60 * 1000 }))
	assert.equal(userTest().onInit(ctx), undefined)
	await settle()
	assert.equal(localStorage.getItem(ACTIVE_KEY), null)
	assert.equal(lazyLoaded(), false)
	assert.equal(fetchCalls.length, 0)
})

test('destroyed before the chunk lands: the recorder never starts', async () => {
	location.search = '?usero_test=demo'
	const plugin = userTest(options)
	const pending = plugin.onInit(ctx)
	plugin.onDestroy(ctx)
	await pending
	await settle()
	assert.equal(fetchCalls.length, 0)
})

test('a test link loads the recorder and creates the session', async () => {
	location.search = '?usero_test=demo'
	const pending = userTest(options).onInit(ctx)
	assert.ok(pending instanceof Promise)
	await pending
	await settle()
	if (nodeModule.registerHooks) assert.equal(lazyLoaded(), true)
	assert.deepEqual(fetchCalls, ['https://api.example.test/api/user-test-sessions'])
})

test('a resumable stored session re-seats the replay id before the chunk loads', async () => {
	location.search = ''
	fetchCalls.length = 0
	const sdkSessionId = 'a1b2c3d4-aaaa-bbbb'
	localStorage.setItem(ACTIVE_KEY, JSON.stringify({ slug: 'demo', sessionId: 'sess1', nextChunkIndex: 3, startedAt: Date.now(), sdkSessionId }))
	const pending = userTest(options).onInit(ctx)
	assert.deepEqual(reseats, [sdkSessionId], 'reseat is synchronous, before any await')
	await pending
	await settle()
	assert.deepEqual(fetchCalls, ['https://api.example.test/api/user-test-sessions/sess1/adopt'])
})
