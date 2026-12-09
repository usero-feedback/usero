// The "You're done." finish card: no payout on an unpaid test, and the tasks row says only what the server counted.
//
// Run with: node --test tests/user-test-finish-card.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'

// Just enough DOM for showThanksScreen: elements keep their innerHTML and children; queries find nothing, so the
// interactive wiring returns early and the test reads the markup the card was built with.
class FakeElement {
	constructor(tag) {
		this.tag = tag
		this.children = []
		this.innerHTML = ''
		this.textContent = ''
		this.className = ''
		this.style = {}
		this.attrs = {}
		this.classList = { add() {}, remove() {} }
	}
	setAttribute(name, value) { this.attrs[name] = value }
	appendChild(child) { this.children.push(child); return child }
	querySelector() { return null }
	querySelectorAll() { return [] }
	addEventListener() {}
	remove() {}
	get html() { return this.innerHTML + this.textContent + this.children.map(c => c.html).join('') }
}

globalThis.window = {
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: id => clearTimeout(id),
	addEventListener() {},
	requestAnimationFrame() {},
}
globalThis.document = { createElement: tag => new FakeElement(tag) }

const { showThanksScreen } = await import('../dist-test/user-test-ui.js')
const { parsePaymentSummary } = await import('../dist-test/user-test-session.js')

function render(payment, survey = null) {
	const root = new FakeElement('root')
	showThanksScreen(root, {
		payment,
		survey,
		onPayout: async () => true,
		onSubmitNote() {},
		onSubmitSurvey: async () => {},
		onSkip() {},
		onResume() {},
	})
	return root.html
}

// The checks list rows, as [icon state, label].
function rows(html) {
	return [...html.matchAll(/<li><span class="ic (done|todo)"[^>]*>.*?<\/span><span>([^<]*)<\/span><\/li>/g)].map(m => [m[1], m[2]])
}

const paid = { qualified: true, reward: '$20', payoutEmail: 'sam@example.com', tasksDone: 3, tasksTotal: 3, exit: null }
const NPS = { formId: 'f', metric: 'nps', question: 'How likely are you to recommend us?', min: 0, max: 10, minLabel: null, maxLabel: null, followUpLabel: null, followUpPlaceholder: null }

test('unpaid test (server sends no payment block): no payout and no reward wording anywhere', () => {
	for (const survey of [null, NPS]) {
		const html = render(null, survey)
		assert.match(html, /You're done\./)
		assert.doesNotMatch(html, /reward|payout|send my|where should we send/i)
	}
	assert.match(render(null), /Anything you would add\?/)
})

test('a payment block with no reward (server before 1.8.3) still shows no payout', () => {
	const html = render({ ...paid, reward: null })
	assert.doesNotMatch(html, /reward|payout|where should we send/i)
	assert.match(html, /Anything you would add\?/)
})

test('paid test asks where to send the reward', () => {
	const html = render(paid)
	assert.match(html, /Where should we send \$20\?/)
	assert.match(html, /Send <span class="amt">\$20<\/span> to sam@example\.com/)
})

test('all tasks done: the green "All N tasks completed" row leads', () => {
	assert.deepEqual(rows(render(paid)), [
		['done', 'All 3 tasks completed'],
		['done', 'Recording stopped and saved'],
		['done', 'Screen replay uploaded'],
	])
	assert.deepEqual(rows(render({ ...paid, tasksDone: 1, tasksTotal: 1 }))[0], ['done', '1 task completed'])
})

test('some tasks done: an honest, muted count after the verified rows', () => {
	const list = rows(render({ ...paid, tasksDone: 1 }))
	assert.deepEqual(list.at(-1), ['todo', '1 of 3 tasks ticked'])
	assert.ok(!list.some(([, label]) => /All \d+ tasks/.test(label)))
})

test('none counted: never claims completion, says the tasks go for review', () => {
	assert.deepEqual(rows(render({ ...paid, tasksDone: 0 })).at(-1), ['todo', '3 tasks sent for review'])
	assert.deepEqual(rows(render({ ...paid, tasksDone: 0, tasksTotal: 1 })).at(-1), ['todo', '1 task sent for review'])
})

test('no tasks: just the recording and replay rows', () => {
	assert.deepEqual(rows(render({ ...paid, tasksDone: 0, tasksTotal: 0 })).map(([, l]) => l), ['Recording stopped and saved', 'Screen replay uploaded'])
})

test('parsePaymentSummary reads tasksDone, defaulting to 0', () => {
	assert.equal(parsePaymentSummary({ qualified: true, tasksDone: 2, tasksTotal: 3 }).tasksDone, 2)
	assert.equal(parsePaymentSummary({ qualified: true, tasksTotal: 3 }).tasksDone, 0)
})
