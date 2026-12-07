// Post-test survey plumbing: the config parser and the adopt payload. Old servers send no survey, garbage parses to null.
//
// Run with: node --test tests/user-test-survey.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'

const pageListeners = []
globalThis.window = {
	localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id),
	addEventListener: (type, fn) => type === 'pagehide' && pageListeners.push(fn),
}

const { __test__ } = await import('../dist/plugins/user-test.js')
const { parseSurveyConfig, adoptSession } = __test__
// Test-only builds (tsup.test.config.ts), so these stay out of the published entry.
const { submitSurveyAnswer } = await import('../dist-test/user-test-session.js')
const { scoreSaver } = await import('../dist-test/user-test-survey.js')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const NPS = {
	formId: 'form_nps',
	metric: 'nps',
	question: 'How likely are you to recommend us to a friend or colleague?',
	min: 0,
	max: 10,
	minLabel: 'Not likely',
	maxLabel: 'Very likely',
	followUpLabel: "What's the main reason for your score?",
	followUpPlaceholder: 'Tell us in a sentence or two',
}

test('parseSurveyConfig: round-trips a server config', () => {
	assert.deepEqual(parseSurveyConfig(NPS), NPS)
})

test('parseSurveyConfig: missing anchors and follow-up become null', () => {
	const parsed = parseSurveyConfig({ metric: 'csat', question: 'How satisfied?', min: 1, max: 5 })
	assert.deepEqual(parsed, {
		formId: null,
		metric: 'csat',
		question: 'How satisfied?',
		min: 1,
		max: 5,
		minLabel: null,
		maxLabel: null,
		followUpLabel: null,
		followUpPlaceholder: null,
	})
})

test('parseSurveyConfig: absent or malformed is no survey', () => {
	assert.equal(parseSurveyConfig(undefined), null)
	assert.equal(parseSurveyConfig(null), null)
	assert.equal(parseSurveyConfig({ ...NPS, metric: 'pmf' }), null)
	assert.equal(parseSurveyConfig({ ...NPS, question: '' }), null)
	assert.equal(parseSurveyConfig({ ...NPS, min: 10, max: 0 }), null)
	assert.equal(parseSurveyConfig({ ...NPS, max: 'ten' }), null)
})

test('adoptSession: carries the survey, and an old server (no key) means none', async () => {
	const orig = globalThis.fetch
	try {
		globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => ({ sessionId: 's', clientId: 'c', tasks: [], survey: NPS }) })
		const withSurvey = await adoptSession('https://x', 's')
		assert.equal(withSurvey.kind, 'ok')
		assert.deepEqual(withSurvey.survey, NPS)

		globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => ({ sessionId: 's', clientId: 'c', tasks: [] }) })
		const old = await adoptSession('https://x', 's')
		assert.equal(old.kind, 'ok')
		assert.equal(old.survey, null)
	} finally {
		globalThis.fetch = orig
	}
})

test('submitSurveyAnswer: sends the form id from session start, and none when the config had none', async () => {
	const orig = globalThis.fetch
	const bodies = []
	try {
		globalThis.fetch = async (_url, init) => {
			bodies.push(JSON.parse(init.body))
			return { ok: true, status: 200 }
		}
		await submitSurveyAnswer('https://x', 's', { score: 3, reason: '  slow  ' }, 'form_ces')
		await submitSurveyAnswer('https://x', 's', { score: 9 }, null)
		assert.deepEqual(bodies, [{ survey: { score: 3, reason: 'slow', formId: 'form_ces' } }, { survey: { score: 9 } }])
	} finally {
		globalThis.fetch = orig
	}
})

test('scoreSaver: a tap saves at once, arrow moves save once where they stop', async () => {
	let saves = 0
	const saver = scoreSaver(() => saves++, 20)
	saver.now()
	assert.equal(saves, 1)
	saver.later()
	saver.later()
	saver.later()
	assert.equal(saves, 1)
	await wait(40)
	assert.equal(saves, 2)
})

test('scoreSaver: pagehide flushes a pending arrow save, and does nothing when none is pending', () => {
	let saves = 0
	const saver = scoreSaver(() => saves++, 10_000)
	const onPagehide = pageListeners.at(-1)
	onPagehide()
	assert.equal(saves, 0)
	saver.later()
	onPagehide()
	assert.equal(saves, 1)
	onPagehide()
	assert.equal(saves, 1)
})

test('scoreSaver: cancel drops a pending save (the reason send carries the score)', async () => {
	let saves = 0
	const saver = scoreSaver(() => saves++, 10)
	saver.later()
	saver.cancel()
	await wait(30)
	assert.equal(saves, 0)
})
