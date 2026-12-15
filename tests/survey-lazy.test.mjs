// The survey entry ships on every page of a site that asks, so it must stay a gate: no popup chunk, no request, until
// ask() has someone new to ask. The popup itself is exercised in real browsers by browser-survey.mjs.
// Run with: node --test tests/survey-lazy.test.mjs (after npm run build)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../dist/plugins/survey.js', import.meta.url), 'utf8')

const stored = new Map()
let storageBlocked = false
globalThis.localStorage = {
	getItem: k => {
		if (storageBlocked) throw new Error('blocked')
		return stored.get(k) ?? null
	},
	setItem: (k, v) => {
		if (storageBlocked) throw new Error('blocked')
		stored.set(k, v)
	},
}
const fetches = []
globalThis.fetch = async (url, init) => {
	fetches.push({ url: String(url), init })
	return { ok: false, status: 404, json: async () => ({}) }
}
const ctx = { clientId: 'c 1', baseUrl: 'https://api.example.test/' }
const settle = () => new Promise(resolve => setTimeout(resolve, 20))
// A fresh copy of the module per test: its state is per page.
let copy = 0
const load = () => import(`../dist/plugins/survey.js?copy=${++copy}`)
function reset() {
	fetches.length = 0
	stored.clear()
	storageBlocked = false
	globalThis.document = { querySelector: () => null }
}

test('the popup is a lazy chunk, and none of it is in the entry', () => {
	assert.match(source, /import\(\s*(?:\/\*[^*]*\*\/\s*)?['"]\.\.?\/[^'"]*popup/)
	assert.doesNotMatch(source, /visualViewport|aria-labelledby/)
	assert.doesNotMatch(source, /^import .*['"]\.\.?\//m)
})

test('on a server ask() does nothing', async () => {
	reset()
	delete globalThis.document
	const { ask } = await load()
	await ask('q')
	assert.equal(fetches.length, 0)
})

test('asks for the question once the widget is there, even when ask() came first', async () => {
	reset()
	const { survey, ask } = await load()
	await ask('not-feeling-your-posters')
	assert.equal(fetches.length, 0)
	survey().onInit(ctx)
	await settle()
	assert.deepEqual(
		fetches.map(f => f.url),
		['https://api.example.test/api/surveys/not-feeling-your-posters?clientId=c%201'],
	)
})

test('someone already asked costs no request', async () => {
	reset()
	stored.set('usero:survey:q', '1')
	const { survey, ask } = await load()
	survey().onInit(ctx)
	await ask('q')
	assert.equal(fetches.length, 0)
})

test('blocked storage and a failing network never throw into the host page', async () => {
	reset()
	storageBlocked = true
	const { survey, ask } = await load()
	survey().onInit(ctx)
	await ask('q')
	const realFetch = globalThis.fetch
	globalThis.fetch = async () => {
		throw new TypeError('offline')
	}
	await ask('r')
	globalThis.fetch = realFetch
	assert.equal(fetches.length, 1)
})

test('a survey that cannot show is fetched once per page load, whatever the reason', async () => {
	reset()
	const { survey, ask } = await load()
	survey().onInit(ctx)
	await ask('q')
	await ask('q')
	await Promise.all([ask('q'), ask('q')])
	assert.equal(fetches.length, 1)
	await ask('other')
	assert.equal(fetches.length, 2)
})

test('a destroyed widget stops asking, and a remount that overlaps it keeps working', async () => {
	reset()
	const { survey, ask } = await load()
	const plugin = survey()
	const next = { ...ctx }
	plugin.onInit(ctx)
	plugin.onInit(next)
	plugin.onDestroy(ctx)
	await ask('a')
	assert.equal(fetches.length, 1)
	plugin.onDestroy(next)
	await ask('b')
	assert.equal(fetches.length, 1)
	assert.equal(stored.size, 0)
})
