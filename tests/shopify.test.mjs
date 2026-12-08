// @usero/sdk/shopify: the server-only uninstall and redact helpers (docs/SHOPIFY-APP-EVENTS.md).
//
// Run with: node --test tests/shopify.test.mjs

import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const { shopifyUninstalled, shopifyRedact, DEFAULT_SHOPIFY_API_URL } = await import('../dist/shopify.js')
const cjs = (await import('node:module')).createRequire(import.meta.url)('../dist/shopify.cjs')

const KEY = 'usk_abcdefghijklmnopqrstuvwxyz012345'
const realFetch = globalThis.fetch
const realWarn = console.warn

// Swaps fetch and console.warn for the test; returns what was called.
function stub(respond) {
	const calls = []
	const warnings = []
	globalThis.fetch = async (url, init) => {
		calls.push({ url, init, body: JSON.parse(init.body) })
		return respond(url, init)
	}
	console.warn = (...args) => warnings.push(args.join(' '))
	return { calls, warnings }
}

const json = (status, body, headers = {}) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

afterEach(() => {
	globalThis.fetch = realFetch
	console.warn = realWarn
})

// The webhook body Shopify sends for app/uninstalled: the whole shop, owner details included.
const PAYLOAD = {
	id: 690933842,
	name: 'Bloom & Wick',
	email: 'owner@bloom.example',
	customer_email: 'help@bloom.example',
	phone: '+61 400 000 000',
	address1: '1 Main St',
	city: 'Melbourne',
	shop_owner: 'Jane Citizen',
	plan_name: 'basic',
	country_code: 'AU',
	domain: 'bloom.example',
	myshopify_domain: 'bloom-and-wick.myshopify.com',
}

test('no key: sends nothing, warns once, resolves', async () => {
	const { calls, warnings } = stub(() => json(202, {}))
	assert.deepEqual(await shopifyUninstalled({ shop: 'a.myshopify.com', payload: PAYLOAD, key: undefined }), {
		ok: false,
		error: 'missing_key',
	})
	assert.deepEqual(await shopifyRedact({ shop: 'a.myshopify.com', key: '  ' }), { ok: false, error: 'missing_key' })
	assert.equal(calls.length, 0)
	assert.equal(warnings.length, 1)
	assert.match(warnings[0], /USERO_SERVER_KEY/)
})

test('uninstall: POSTs only the allowed fields with the bearer key', async () => {
	const { calls, warnings } = stub(() =>
		json(202, { accepted: true, merchantId: 'm1', merchantUrl: 'https://usero.io/x' }),
	)
	const result = await shopifyUninstalled({ shop: 'bloom-and-wick.myshopify.com', payload: PAYLOAD, key: KEY })
	assert.deepEqual(result, { ok: true, status: 202 })
	assert.equal(calls.length, 1)
	assert.equal(calls[0].url, 'https://usero.io/api/shopify/events')
	assert.equal(calls[0].init.method, 'POST')
	assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`)
	assert.equal(calls[0].init.headers['Content-Type'], 'application/json')
	assert.deepEqual(calls[0].body, {
		type: 'app_uninstalled',
		shop: 'bloom-and-wick.myshopify.com',
		shopName: 'Bloom & Wick',
		shopifyPlan: 'basic',
		countryCode: 'AU',
	})
	assert.ok(!calls[0].init.body.includes('owner@bloom.example'))
	assert.ok(!calls[0].init.body.includes('Jane'))
	assert.equal(warnings.length, 0)
	assert.equal(DEFAULT_SHOPIFY_API_URL, 'https://usero.io')
})

test('uninstall: shapes odd payload values to pass the strict schema', async () => {
	const { calls } = stub(() => json(202, { accepted: true }))
	await shopifyUninstalled({
		shop: '  HTTPS://Bloom.MyShopify.com/ ',
		payload: { name: `  ${'n'.repeat(250)}  `, plan_name: 'p'.repeat(100), country_code: 'au' },
		key: KEY,
	})
	assert.deepEqual(calls[0].body, {
		type: 'app_uninstalled',
		shop: 'bloom.myshopify.com',
		shopName: 'n'.repeat(200),
		shopifyPlan: 'p'.repeat(80),
		countryCode: 'AU',
	})

	await shopifyUninstalled({ shop: 'b.myshopify.com', payload: { name: '   ', plan_name: 42, country_code: 'AUS' }, key: KEY })
	assert.deepEqual(calls[1].body, { type: 'app_uninstalled', shop: 'b.myshopify.com' })

	for (const payload of [undefined, null, 'raw body', 7, ['x']]) {
		await shopifyUninstalled({ shop: 'c.myshopify.com', payload, key: KEY })
		assert.deepEqual(calls.at(-1).body, { type: 'app_uninstalled', shop: 'c.myshopify.com' })
	}
})

test('redact: sends type and shop only, to a custom apiUrl', async () => {
	const { calls } = stub(() => json(202, { accepted: true, merchantId: 'm1' }))
	const result = await shopifyRedact({ shop: 'bloom.myshopify.com', key: KEY, apiUrl: 'https://preview.example.dev/' })
	assert.deepEqual(result, { ok: true, status: 202 })
	assert.equal(calls[0].url, 'https://preview.example.dev/api/shopify/events')
	assert.deepEqual(calls[0].body, { type: 'shop_redact', shop: 'bloom.myshopify.com' })
})

test('200 duplicate and 200 unknown-shop redact count as ok', async () => {
	stub(() => json(200, { duplicate: true }))
	assert.deepEqual(await shopifyUninstalled({ shop: 'a.myshopify.com', key: KEY }), { ok: true, status: 200 })
	stub(() => json(200, { accepted: true, redacted: false }))
	assert.deepEqual(await shopifyRedact({ shop: 'a.myshopify.com', key: KEY }), { ok: true, status: 200 })
})

test('401: resolves not ok with the server error and a key hint', async () => {
	const { warnings } = stub(() => json(401, { error: 'Unknown server key. Create or rotate it in the Shopify app card.' }))
	const result = await shopifyUninstalled({ shop: 'a.myshopify.com', payload: PAYLOAD, key: KEY })
	assert.deepEqual(result, {
		ok: false,
		status: 401,
		error: 'Unknown server key. Create or rotate it in the Shopify app card.',
	})
	assert.equal(warnings.length, 1)
	assert.match(warnings[0], /401/)
	assert.match(warnings[0], /USERO_SERVER_KEY/)
	assert.ok(!warnings[0].includes(KEY), 'never logs the key')
})

test('429: resolves not ok and says why, no retry inside the webhook', async () => {
	const { calls, warnings } = stub(() =>
		json(429, { error: 'Rate limited: 60 events a minute per key' }, { 'Retry-After': '60' }),
	)
	const result = await shopifyRedact({ shop: 'a.myshopify.com', key: KEY })
	assert.deepEqual(result, { ok: false, status: 429, error: 'Rate limited: 60 events a minute per key' })
	assert.equal(calls.length, 1)
	assert.match(warnings[0], /60 events a minute/)
})

test('400 and a 500 with no JSON body resolve not ok', async () => {
	stub(() => json(400, { error: 'Unknown field' }))
	assert.deepEqual(await shopifyUninstalled({ shop: 'a.myshopify.com', key: KEY }), {
		ok: false,
		status: 400,
		error: 'Unknown field',
	})
	stub(() => new Response('<html>Bad gateway</html>', { status: 502 }))
	assert.deepEqual(await shopifyUninstalled({ shop: 'a.myshopify.com', key: KEY }), {
		ok: false,
		status: 502,
		error: 'HTTP 502',
	})
})

test('network failure and a throwing fetch never throw', async () => {
	const { warnings } = stub(() => Promise.reject(new TypeError('fetch failed')))
	assert.deepEqual(await shopifyUninstalled({ shop: 'a.myshopify.com', key: KEY }), { ok: false, error: 'network' })
	assert.match(warnings[0], /fetch failed/)
	globalThis.fetch = () => {
		throw new Error('sync boom')
	}
	assert.deepEqual(await shopifyRedact({ shop: 'a.myshopify.com', key: KEY }), { ok: false, error: 'network' })
})

test('times out at 1.5 s and resolves', async () => {
	stub(
		(_url, init) =>
			new Promise((_resolve, reject) => {
				init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
			}),
	)
	const started = Date.now()
	const result = await shopifyUninstalled({ shop: 'a.myshopify.com', key: KEY })
	const took = Date.now() - started
	assert.deepEqual(result, { ok: false, error: 'timeout' })
	assert.ok(took >= 1400 && took < 2500, `took ${took} ms`)
})

test('a shop that is not <handle>.myshopify.com is skipped without a request', async () => {
	const { calls, warnings } = stub(() => json(202, {}))
	for (const shop of ['bloom.example', '', 'https://admin.shopify.com/store/bloom', undefined]) {
		assert.deepEqual(await shopifyUninstalled({ shop, key: KEY }), { ok: false, error: 'bad_shop' })
	}
	assert.equal(calls.length, 0)
	assert.equal(warnings.length, 4)
})

test('bad arguments never throw', async () => {
	stub(() => json(202, {}))
	assert.equal((await shopifyUninstalled(undefined)).ok, false)
	assert.equal((await shopifyRedact(null)).ok, false)
})

test('CJS build exports the same helpers', () => {
	assert.equal(typeof cjs.shopifyUninstalled, 'function')
	assert.equal(typeof cjs.shopifyRedact, 'function')
})

test('the build touches no browser globals', async () => {
	const source = await readFile(new URL('../dist/shopify.js', import.meta.url), 'utf8')
	for (const name of ['window', 'document', 'localStorage', 'navigator']) {
		assert.ok(!new RegExp(`\\b${name}\\b`).test(source), `dist/shopify.js mentions ${name}`)
	}
})
