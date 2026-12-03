// The script-tag build exposes Usero.sessionReplay(), carries no rrweb, and imports the
// pinned ESM replay build only once a recording starts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const iife = readFileSync(new URL('../dist/usero.iife.js', import.meta.url), 'utf8')
const expectedUrl = `https://unpkg.com/@usero/sdk@${pkg.version}/dist/replay.js`

// Runs the IIFE in a fresh context; dynamic import() resolves to a fake replay module.
function loadIife() {
	const imports = []
	const calls = []
	const fakeReplay = {
		sessionReplay: options => {
			calls.push(['factory', options])
			return {
				name: 'session-replay',
				onInit: ctx => calls.push(['onInit', ctx]),
				onFeedbackSubmit: () => ({ sessionReplayId: 'sr_1', replayOffsetMs: 5 }),
				afterFeedbackSubmit: () => calls.push(['afterFeedbackSubmit']),
				onDestroy: () => calls.push(['onDestroy']),
				start: () => calls.push(['start']),
				stop: () => calls.push(['stop']),
			}
		},
	}
	// vm's own dynamic-import hook needs --experimental-vm-modules, so the one import() call is swapped for a stub.
	const importStub = specifier => {
		imports.push(specifier)
		return Promise.resolve(fakeReplay)
	}
	assert.equal(iife.split('import(').length, 2, 'expected exactly one dynamic import in the IIFE')
	const context = vm.createContext({ console, window: {}, __importStub__: importStub })
	vm.runInContext(`${iife.replace('import(', '__importStub__(')}\nthis.Usero = Usero`, context)
	return { Usero: context.Usero, imports, calls }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20))

test('IIFE bundle contains no rrweb code', () => {
	assert.ok(!/rrweb/i.test(iife), 'rrweb must stay out of the script-tag bundle')
	assert.ok(iife.includes(expectedUrl), `IIFE should import ${expectedUrl}`)
})

test('the WordPress vendored bundle has no replay loader or remote script URL', () => {
	const wp = readFileSync(new URL('../wordpress/assets/js/vendor/usero-sdk.iife.js', import.meta.url), 'utf8')
	assert.ok(wp.includes(`@usero/sdk v${pkg.version}`), 'vendored copy should match this build')
	assert.ok(!/unpkg\.com|jsdelivr\.net|\bimport\(/.test(wp), 'WordPress.org bans remote scripts')
	assert.ok(wp.includes('initUseroFeedbackWidget'))
})

test('Usero.sessionReplay is exposed and imports nothing until it starts', async () => {
	const { Usero, imports } = loadIife()
	assert.equal(typeof Usero.sessionReplay, 'function')
	assert.equal(typeof Usero.initUseroFeedbackWidget, 'function')
	const plugin = Usero.sessionReplay({ sampleRate: 0.5 })
	assert.equal(plugin.name, 'session-replay')
	await settle()
	assert.deepEqual(imports, [])
	assert.equal(plugin.onFeedbackSubmit({}, {}), undefined)
})

test('onInit imports the pinned replay build once and delegates every hook', async () => {
	const { Usero, imports, calls } = loadIife()
	const plugin = Usero.sessionReplay({ sampleRate: 0.5 })
	const ctx = { clientId: 'c1' }
	plugin.onInit(ctx)
	plugin.afterFeedbackSubmit(ctx, {})
	await settle()
	assert.deepEqual(imports, [expectedUrl])
	assert.deepEqual(calls.map(c => c[0]), ['factory', 'onInit', 'afterFeedbackSubmit'])
	assert.deepEqual(calls[0][1], { sampleRate: 0.5 })
	assert.equal(calls[1][1], ctx)
	assert.deepEqual(plugin.onFeedbackSubmit(ctx, {}), { sessionReplayId: 'sr_1', replayOffsetMs: 5 })
	plugin.onDestroy(ctx)
	assert.equal(calls.at(-1)[0], 'onDestroy')
	assert.equal(imports.length, 1)
})

test('stop() before the import lands means recording never starts', async () => {
	const { Usero, calls } = loadIife()
	const replay = Usero.sessionReplay()
	replay.start()
	replay.stop()
	await settle()
	assert.ok(!calls.some(c => c[0] === 'start'))
	replay.start()
	await settle()
	assert.equal(calls.at(-1)[0], 'start')
})
