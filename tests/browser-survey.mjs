// Survey popup in a real browser: the built dist on a page, a cross-origin mock API, and every way the card could be covered.
// The soft keyboard is simulated by swapping window.visualViewport, since headless browsers have none.
// Run after `npm run build`: node tests/browser-survey.mjs [chromium|webkit] [screenshot dir]

import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = join(dirname(fileURLToPath(import.meta.url)), '../dist')
const PAGE_PORT = Number(process.env.SURVEY_PAGE_PORT ?? 5261)
const API_PORT = PAGE_PORT + 1
const QUESTION = {
	question: 'Not feeling your posters?',
	options: ["Doesn't look like us", 'Not our style', 'Just looking', 'Something else'],
	more: 'Thanks. Tell us more?',
	placeholder: 'Optional',
	thanks: 'Sent. Thank you!',
}

export function pageHtml(extra = '') {
	return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Host page</title>
<style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui;background:#14181d;color:#eee}main{padding:16px}</style></head><body>
<main><h1>Your photos</h1>${'<p>Pick four photos of your family on the snow and we will turn them into posters.</p>'.repeat(24)}</main>${extra}
<script type=module>
import { initUseroFeedbackWidget } from '/dist/vanilla.js'
import { survey, ask } from '/dist/plugins/survey.js'
window.ask = ask
const early = new URLSearchParams(location.search).has('early')
if (early) ask('q')
window.start = () => { window.widget = initUseroFeedbackWidget({ clientId: 'client_test', baseUrl: 'http://localhost:${API_PORT}', plugins: [survey()] }) }
start()
window.ready = true
</script></body></html>`
}

// What the mock API saw, and how it should misbehave.
export const api = { posts: [], preflights: 0, gets: 0, fail: 0, question: QUESTION, extra: '' }

export function startServers() {
	const pages = createServer(async (req, res) => {
		const path = new URL(req.url ?? '/', 'http://x').pathname
		if (path.startsWith('/dist/')) {
			try {
				const body = await readFile(join(DIST, normalize(path.slice(6))))
				res.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/plain' }).end(body)
			} catch {
				res.writeHead(404).end()
			}
			return
		}
		res.writeHead(200, { 'content-type': 'text/html' }).end(pageHtml(api.extra))
	})
	const mock = createServer((req, res) => {
		const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-credentials': 'true' }
		if (req.method === 'OPTIONS') api.preflights += 1
		if (!req.url?.startsWith('/api/surveys/')) return res.writeHead(404, cors).end()
		if (req.method === 'GET') {
			api.gets += 1
			return res.writeHead(api.status ?? (api.question ? 200 : 404), { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(api.question))
		}
		let body = ''
		req.on('data', chunk => (body += chunk))
		req.on('end', () => {
			const failed = api.fail > 0
			if (failed) api.fail -= 1
			api.posts.push({ ...JSON.parse(body || '{}'), failed, type: req.headers['content-type'] })
			res.writeHead(failed ? 503 : 200, { ...cors, 'content-type': 'application/json' }).end('{}')
		})
	})
	return Promise.all([
		new Promise(resolve => pages.listen(PAGE_PORT, () => resolve(undefined))),
		new Promise(resolve => mock.listen(API_PORT, () => resolve(undefined))),
	]).then(() => ({ url: `http://localhost:${PAGE_PORT}/`, stop: () => [pages, mock].forEach(s => (s.closeAllConnections(), s.close())) }))
}

// Runs in the page: where everything is, in layout-viewport pixels, and what is really under each point.
function measure() {
	const root = document.querySelector('[data-usero-widget]')?.shadowRoot
	const card = root?.querySelector('.sv')
	if (!root || !card) return null
	const vv = window.visualViewport
	const box = el => {
		if (!el) return null
		const r = el.getBoundingClientRect()
		return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }
	}
	const hit = el => {
		const r = el?.getBoundingClientRect()
		if (!r || r.width === 0) return false
		const top = root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
		return top === el || el.contains(top)
	}
	const [x, input, send] = ['.x', 'input', 'form button'].map(s => card.querySelector(s))
	const shownInput = input && getComputedStyle(input.parentElement).display !== 'none' ? input : null
	const bar = document.querySelector('[data-bar]')
	return {
		view: { top: vv.offsetTop, bottom: vv.offsetTop + vv.height, left: vv.offsetLeft, right: vv.offsetLeft + vv.width },
		card: box(card),
		x: box(x),
		xHit: hit(x),
		input: box(shownInput),
		inputHit: shownInput ? hit(input) : null,
		inputFont: shownInput ? parseFloat(getComputedStyle(input).fontSize) : null,
		send: shownInput ? box(send) : null,
		sendHit: shownInput ? hit(send) : null,
		bar: box(bar),
		tabVisible: getComputedStyle(root.querySelector('.fb-btn')).visibility !== 'hidden',
		sideways: document.documentElement.scrollWidth > innerWidth,
		insideScroll: (b => b.scrollWidth > b.clientWidth + 1)(card.querySelector('.b')),
		buttons: [...card.querySelectorAll('.g > button')].filter(b => b.offsetHeight).map(b => ({ h: b.offsetHeight, over: b.scrollWidth > b.clientWidth + 1 })),
	}
}

function problems(m, { picked }) {
	const out = []
	if (!m) return ['no card']
	const inside = (name, b, slack = 1) => {
		if (!b) return out.push(`${name} missing`)
		if (b.top < m.view.top - slack || b.bottom > m.view.bottom + slack || b.left < m.view.left - slack || b.right > m.view.right + slack)
			out.push(`${name} outside view ${JSON.stringify([b.left, b.top, b.right, b.bottom].map(Math.round))} of ${JSON.stringify([m.view.left, m.view.top, m.view.right, m.view.bottom].map(Math.round))}`)
	}
	// Under 80px of screen nothing fits whole; it only has to be closable.
	const tiny = m.view.bottom - m.view.top < 80
	if (!tiny) inside('card', m.card)
	inside('close', m.x, tiny ? 12 : 1)
	if (!m.xHit) out.push('close is covered')
	if (picked) {
		inside('input', m.input)
		inside('send', m.send)
		if (!m.inputHit) out.push('input is covered')
		if (!m.sendHit) out.push('send is covered')
		if (m.inputFont !== null && m.inputFont < 16) out.push(`input font ${m.inputFont}px`)
	}
	const meets = (a, b) => a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 4 && a.left < b.right - 4
	// With under 90px left above the bar the card goes over it on purpose.
	if (m.bar && m.bar.top - m.view.top >= 90 && meets(m.card, m.bar)) out.push('overlaps the page bar')
	if (m.tabVisible) out.push('edge tab showing')
	if (m.sideways) out.push('page scrolls sideways')
	if (m.insideScroll) out.push('card scrolls sideways')
	if (m.buttons.some(b => b.over)) out.push('answer text cut off')
	return out
}

const SIZES = [
	['320', 320, 568],
	['375', 375, 667],
	['402', 402, 874],
	['landscape-568', 568, 320],
	['landscape-667', 667, 375],
	['landscape-874', 874, 402],
	['desktop', 1280, 800],
]

// A stand-in visualViewport: the part of the page a keyboard or a pinch leaves on screen. Follows the real one until told.
const FAKE_VIEW = () => {
	const real = window.visualViewport
	window.__view = {}
	const fake = new EventTarget()
	for (const key of ['offsetTop', 'offsetLeft', 'width', 'height', 'scale'])
		Object.defineProperty(fake, key, { get: () => window.__view[key] ?? real[key] })
	Object.defineProperty(fake, 'pageTop', { get: () => fake.offsetTop + scrollY })
	Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake })
}
async function fakeView(page, view) {
	// A real keyboard or pinch fires these; the popup is driven by them, not by a timer.
	await page.evaluate(v => {
		window.__view = v
		for (const type of ['resize', 'scroll']) window.visualViewport.dispatchEvent(new Event(type))
	}, view)
	await page.waitForTimeout(150)
}

async function open(browser, url, { width, height, query = '', extra = '', seen = false, mobile = true }) {
	api.extra = extra
	const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile })
	const page = await ctx.newPage()
	await page.addInitScript(FAKE_VIEW)
	page.on('pageerror', e => console.log('PAGE ERROR', e.message))
	await page.goto(url + query)
	await page.waitForFunction('window.ready')
	if (seen) await page.evaluate(() => localStorage.setItem('usero:survey:q', '1'))
	return { ctx, page }
}
const askAndWait = async page => {
	await page.evaluate(() => window.ask('q'))
	await page.waitForFunction(() => document.querySelector('[data-usero-widget]')?.shadowRoot.querySelector('.sv'))
	await page.waitForTimeout(400)
}
// The picked answer's accessible name ends with its tick.
const tap = (page, text) => page.locator('.sv .g > button', { hasText: text }).click()

export async function run(engine, name, shots) {
	if (shots) mkdirSync(shots, { recursive: true })
	let failed = 0
	let passed = 0
	const check = (label, ok, note = '') => {
		if (ok) passed += 1
		else failed += 1
		if (!ok) console.log(`FAIL [${name}] ${label} ${note}`)
	}
	const snap = (page, label) => (shots ? page.screenshot({ path: join(shots, `${name}-${label}.png`) }) : undefined)
	const servers = await startServers()
	const browser = await engine.launch({ headless: true })
	try {
		// ── Nothing covered ────────────────────────────────────────────
		const BARS = [
			['', 'no-bar'],
			['<div data-bar style="position:fixed;left:0;right:0;bottom:0;height:64px;background:#e33;z-index:999999">Buy</div>', 'fixed-bar'],
			['<div data-bar style="position:fixed;left:12px;right:12px;bottom:16px;height:52px;background:#e33;z-index:999999;border-radius:26px">Buy</div>', 'floating-bar'],
			['<div data-bar style="position:sticky;bottom:0;height:56px;background:#e33;z-index:5">Buy</div>', 'sticky-bar'],
			['<div data-bar style="position:fixed;right:16px;bottom:20px;width:60px;height:60px;border-radius:30px;background:#e33;z-index:999999">Chat</div>', 'chat-bubble'],
		]
		for (const [size, width, height] of SIZES) {
			for (const [extra, bar] of BARS) {
				const { ctx, page } = await open(browser, servers.url, { width, height, extra, mobile: size !== 'desktop' })
				try {
					await askAndWait(page)
					let found = problems(await page.evaluate(measure), { picked: false })
					check(`${size} ${bar} asked`, found.length === 0, found.join('; '))
					if (bar === 'no-bar' || bar === 'fixed-bar') await snap(page, `${size}-${bar}-asked`)
					await tap(page, 'Something else')
					await page.waitForTimeout(400)
					found = problems(await page.evaluate(measure), { picked: true })
					check(`${size} ${bar} picked`, found.length === 0, found.join('; '))
					if (bar === 'no-bar') await snap(page, `${size}-picked`)
					if (size === 'desktop') continue
					// Keyboard up, at the top of the page and panned, in portrait and a very short landscape.
					const short = height < 420
					const left = short ? Math.max(110, height - 230) : height - 320
					for (const [label, offsetTop] of [['keyboard', 0], ['keyboard-panned', height - left], ['keyboard-half', Math.round((height - left) / 2)]]) {
						await fakeView(page, { offsetTop, offsetLeft: 0, width, height: left, scale: 1 })
						found = problems(await page.evaluate(measure), { picked: true })
						check(`${size} ${bar} ${label} (${left}px left)`, found.length === 0, found.join('; '))
						if (bar === 'no-bar' && offsetTop === 0) await snap(page, `${size}-keyboard`)
					}
					// Pinched to 2x with the keyboard up, in the middle of the page.
					await fakeView(page, { offsetTop: 60, offsetLeft: width / 4, width: width / 2, height: left / 2, scale: 2 })
					found = problems(await page.evaluate(measure), { picked: false })
					check(`${size} ${bar} pinched 2x, keyboard`, found.length === 0, found.join('; '))
					await fakeView(page, {})
					found = problems(await page.evaluate(measure), { picked: true })
					check(`${size} ${bar} keyboard away again`, found.length === 0, found.join('; '))
				} finally {
					await ctx.close()
				}
			}
		}
		// Keyboard hiding sideways: rotate with the question up, then with the keyboard up.
		{
			const { ctx, page } = await open(browser, servers.url, { width: 375, height: 667 })
			await askAndWait(page)
			await tap(page, 'Something else')
			for (const [w, h] of [[667, 375], [375, 667], [568, 320]]) {
				await page.setViewportSize({ width: w, height: h })
				await page.waitForTimeout(300)
				const found = problems(await page.evaluate(measure), { picked: true })
				check(`rotated to ${w}x${h}`, found.length === 0, found.join('; '))
			}
			await ctx.close()
		}
		// 200% text, by browser zoom (half the width) and by the Android font-size setting (text only).
		for (const how of ['zoom', 'text']) {
			const { ctx, page } = await open(browser, servers.url, how === 'zoom' ? { width: 188, height: 334 } : { width: 375, height: 667 })
			await askAndWait(page)
			if (how === 'text')
				await page.evaluate(() => {
					const style = document.createElement('style')
					style.textContent = '.sv{font-size:30px!important}.sv p{font-size:34px!important}.sv input{font-size:32px!important}'
					document.querySelector('[data-usero-widget]').shadowRoot.append(style)
				})
			await page.waitForTimeout(300)
			let found = problems(await page.evaluate(measure), { picked: false })
			check(`200% ${how} asked`, found.length === 0, found.join('; '))
			await snap(page, `200-${how}-asked`)
			await tap(page, 'Something else')
			await page.waitForTimeout(300)
			const { width, height } = page.viewportSize()
			await fakeView(page, { offsetTop: 0, offsetLeft: 0, width, height: Math.round(height * 0.45), scale: 1 })
			found = problems(await page.evaluate(measure), { picked: true })
			check(`200% ${how} keyboard`, found.length === 0, found.join('; '))
			await snap(page, `200-${how}-keyboard`)
			await ctx.close()
		}
		// No room at all: still closable.
		{
			const { ctx, page } = await open(browser, servers.url, { width: 568, height: 320 })
			await askAndWait(page)
			await fakeView(page, { offsetTop: 20, offsetLeft: 0, width: 568, height: 70, scale: 1 })
			const m = await page.evaluate(measure)
			check('70px of room: close button reachable', m.xHit && m.x.bottom <= m.view.bottom + 12 && m.x.top >= m.view.top - 12, JSON.stringify(m))
			await ctx.close()
		}
		// App shells: a flex column or grid body must not get a new item or lose any height to the popup.
		for (const [kind, css] of [
			['flex', 'body{display:flex;flex-direction:column;height:100vh;gap:10px}main{flex:1;overflow:auto}'],
			['grid', 'body{display:grid;grid-template-rows:auto 1fr;height:100vh}main{overflow:auto}'],
		]) {
			const { ctx, page } = await open(browser, servers.url, { width: 375, height: 667, extra: `<style>${css}</style>` })
			const shell = () => page.evaluate(() => JSON.stringify([...document.body.children].map(c => c.getBoundingClientRect().height)))
			const before = await shell()
			await askAndWait(page)
			const during = await shell()
			check(`${kind} body: the page's layout is unchanged`, during === before, `${before} -> ${during}`)
			const found = problems(await page.evaluate(measure), { picked: false })
			check(`${kind} body: card in view`, found.length === 0, found.join('; '))
			await ctx.close()
		}
		// A bar that slides in later, and the widget's own panel.
		{
			const { ctx, page } = await open(browser, servers.url, { width: 375, height: 667 })
			await askAndWait(page)
			await page.evaluate(() => {
				document.body.insertAdjacentHTML('beforeend', '<div data-bar style="position:fixed;left:0;right:0;bottom:0;height:72px;background:#e33;z-index:9">Buy</div>')
			})
			// No event for this one: the slow fallback has to catch it.
			await page.waitForTimeout(1200)
			const found = problems(await page.evaluate(measure), { picked: false })
			check('bar appears later', found.length === 0, found.join('; '))
			await page.evaluate(() => window.widget.open())
			await page.waitForTimeout(400)
			const covered = await page.evaluate(() => {
				const root = document.querySelector('[data-usero-widget]').shadowRoot
				return root.querySelector('.sv').offsetHeight > 0
			})
			check('the open panel is never covered by the question', !covered)
			await snap(page, 'panel-open')
			await ctx.close()
		}

		// ── The answer gets home, once ─────────────────────────────────
		const fresh = async (opts = {}) => {
			Object.assign(api, { posts: [], preflights: 0, gets: 0, fail: 0, question: QUESTION })
			return open(browser, servers.url, { width: 375, height: 667, ...opts })
		}
		const answers = () => api.posts.filter(p => p.answer)
		{
			const { ctx, page } = await fresh()
			// The site's own inline padding, with !important, must never be touched.
			await page.evaluate(() => document.body.style.setProperty('padding-bottom', '7px', 'important'))
			const before = await page.evaluate(() => [document.body.style.cssText, document.scrollingElement.scrollHeight])
			await askAndWait(page)
			const during = await page.evaluate(() => [document.body.style.cssText, document.scrollingElement.scrollHeight])
			check("the site's padding is untouched", during[0] === before[0], during[0])
			check('the page still gets room to scroll clear of the card', during[1] >= before[1] + 150, `${before[1]} -> ${during[1]}`)
			check('focus is not taken', await page.evaluate(() => document.activeElement === document.body))
			check('marked as asked the moment it shows', await page.evaluate(() => localStorage.getItem('usero:survey:q') === '1'))
			check('shown is counted', api.posts.length === 1 && api.posts[0].answer === undefined)
			await tap(page, 'Just looking')
			await page.waitForTimeout(150)
			check('tap posts at once', answers().length === 1 && answers()[0].answer === 'Just looking', JSON.stringify(api.posts))
			check('no preflight, plain text', api.preflights === 0 && /text\/plain/.test(answers()[0].type))
			check('no keyboard for a plain answer', await page.evaluate(() => document.querySelector('[data-usero-widget]').shadowRoot.activeElement?.tagName !== 'INPUT'))
			await page.locator('.sv input').pressSequentially('nice but ')
			await page.waitForTimeout(200)
			check('half-typed text is never sent', answers().length === 1)
			await page.locator('.sv input').fill('what do they cost')
			await page.keyboard.press('Enter')
			await page.waitForTimeout(200)
			const [first, second] = answers()
			check('text updates the same response', answers().length === 2 && first.key === second.key && second.order > first.order && second.text === 'what do they cost', JSON.stringify(answers()))
			check('thanks', (await page.locator('.sv p').textContent()) === QUESTION.thanks)
			await page.waitForTimeout(2000)
			check('leaves after thanks, page put back', await page.evaluate(([css, height]) => !document.querySelector('[data-usero-widget]').shadowRoot.querySelector('.sv') && document.body.style.cssText === css && document.scrollingElement.scrollHeight === height, before))
			await page.evaluate(() => window.ask('q'))
			await page.reload()
			await page.waitForFunction('window.ready')
			await page.evaluate(() => window.ask('q'))
			await page.waitForTimeout(400)
			check('asked once per person', api.gets === 1)
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			await page.evaluate(() => {
				const b = [...document.querySelector('[data-usero-widget]').shadowRoot.querySelectorAll('.g > button')][0]
				b.click()
				b.click()
				b.click()
			})
			await page.waitForTimeout(500)
			check('double tap is one answer', answers().length === 1, JSON.stringify(answers()))
			check('and stays answered', (await page.locator('.sv p').textContent()) === QUESTION.more)
			check('only the picked answer stays, and it is not a button any more', (await page.locator('.sv .g > button:visible').count()) === 1 && (await page.locator('.sv .g > button:visible').isDisabled()))
			await page.waitForTimeout(8300)
			check('leaves by itself', (await page.locator('.sv').count()) === 0)
			await ctx.close()
		}
		// A real double tap: the second one lands where Send has just appeared, or the close button.
		for (const answer of QUESTION.options) {
			const { ctx, page } = await fresh()
			await askAndWait(page)
			const at = await page.locator('.sv .g > button', { hasText: answer }).boundingBox()
			await page.mouse.dblclick(at.x + at.width - 12, at.y + at.height / 2, { delay: 40 })
			await page.waitForTimeout(400)
			check(`double tap on ${answer} leaves the question up`, (await page.locator('.sv p').textContent().catch(() => '')) === QUESTION.more)
			await ctx.close()
		}
		// Hardly any room, as over a keyboard in landscape: the thanks still shows.
		for (const more of [QUESTION.more, undefined]) {
			const { ctx, page } = await fresh({ width: 568, height: 320 })
			api.question = { ...QUESTION, more }
			await askAndWait(page)
			await tap(page, 'Just looking')
			await fakeView(page, { offsetTop: 0, offsetLeft: 0, width: 568, height: 120, scale: 1 })
			if (more) {
				await page.locator('.sv input').fill('what do they cost')
				await page.keyboard.press('Enter')
				await page.waitForTimeout(200)
			}
			const shown = await page.locator('.sv p').boundingBox()
			check(`thanks shows in a short space${more ? '' : ', no text question'}`, (await page.locator('.sv p').textContent()) === QUESTION.thanks && shown !== null && shown.height > 20)
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			api.fail = 1
			await tap(page, 'Just looking')
			await page.waitForTimeout(2600)
			check('a failed post is retried once', answers().length === 2 && answers()[0].failed && !answers()[1].failed && answers()[0].order === answers()[1].order, JSON.stringify(answers()))
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			api.fail = 9
			await tap(page, 'Just looking')
			await page.waitForTimeout(5000)
			check('and only once', answers().length === 2, String(answers().length))
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			// The tap and the tab closing in the same breath.
			await page.evaluate(() => {
				;[...document.querySelector('[data-usero-widget]').shadowRoot.querySelectorAll('.g > button')][2].click()
				location.href = 'about:blank'
			})
			await page.close()
			await new Promise(r => setTimeout(r, 500))
			check('the tap survives the page going away', answers().length === 1 && answers()[0].answer === 'Just looking', JSON.stringify(api.posts))
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh({ query: '?early' })
			await page.waitForTimeout(600)
			check('ask() before the widget mounts still asks', (await page.locator('.sv').count()) === 1)
			// Safari only tabs to buttons with Option held, by default.
			await page.keyboard.press(name === 'webkit' ? 'Alt+Tab' : 'Tab')
			check('Tab reaches the first answer', await page.evaluate(() => document.querySelector('[data-usero-widget]').shadowRoot.activeElement?.textContent === "Doesn't look like us"))
			await page.keyboard.press('Escape')
			check('Escape closes it', (await page.locator('.sv').count()) === 0)
			check('closing sends no answer', answers().length === 0)
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			await page.locator('.sv .x').click()
			check('close button closes it', (await page.locator('.sv').count()) === 0)
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			const pressed = await page.evaluate(() => {
				let heard = 0
				document.addEventListener('keydown', () => (heard += 1))
				const root = document.querySelector('[data-usero-widget]').shadowRoot
				root.querySelector('.g > button').dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true, composed: true }))
				return heard
			})
			check("typing never reaches the page's shortcuts", pressed === 0)
			await page.evaluate(() => window.widget.destroy())
			check('destroying the widget takes it away and puts the page back', await page.evaluate(() => document.body.style.cssText === '' && !document.querySelector('[data-usero-widget]')))
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			api.question = null
			await page.evaluate(() => window.ask('q'))
			await page.waitForTimeout(300)
			check('a closed survey shows nothing and is not marked', await page.evaluate(() => localStorage.getItem('usero:survey:q') === null && !document.querySelector('[data-usero-widget]').shadowRoot.querySelector('.sv')))
			await page.evaluate(() => Promise.all([window.ask('q'), window.ask('q')]))
			await page.evaluate(() => window.ask('q'))
			await page.waitForTimeout(200)
			check('a survey that is off is fetched once per page load', api.gets === 1, String(api.gets))
			await ctx.close()
		}
		for (const [why, status] of [['refused', 403], ['rate limited', 429], ['broken', 500]]) {
			const { ctx, page } = await fresh()
			api.status = status
			for (let i = 0; i < 3; i++) await page.evaluate(() => window.ask('q'))
			await page.waitForTimeout(200)
			check(`${why}: fetched once per page load`, api.gets === 1, String(api.gets))
			api.status = undefined
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div data-usero-user-test></div>'))
			for (let i = 0; i < 3; i++) await page.evaluate(() => window.ask('q'))
			await page.waitForTimeout(200)
			check('during a user test: not shown, fetched once', api.gets === 1 && (await page.locator('.sv').count()) === 0, String(api.gets))
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			await askAndWait(page)
			const calls = () =>
				page.evaluate(async ms => {
					let n = 0
					const real = document.elementsFromPoint
					document.elementsFromPoint = (...args) => (n++, real.apply(document, args))
					await new Promise(resolve => setTimeout(resolve, ms))
					document.elementsFromPoint = real
					return n
				}, 2100)
			const idle = await calls()
			check('idle: at most one check a second, no fast polling', idle <= 18, String(idle))
			await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }))
			const hidden = await calls()
			check('hidden tab: no checks at all', hidden === 0, String(hidden))
			await page.evaluate(() => {
				delete document.hidden
				setTimeout(() => window.dispatchEvent(new Event('scroll')), 50)
			})
			check('a scroll is answered at once', (await page.evaluate(async () => {
				let n = 0
				const real = document.elementsFromPoint
				document.elementsFromPoint = (...args) => (n++, real.apply(document, args))
				window.dispatchEvent(new Event('scroll'))
				document.elementsFromPoint = real
				return n
			})) > 0)
			await ctx.close()
		}
		{
			const { ctx, page } = await fresh()
			api.question = { ...QUESTION, more: undefined, placeholder: undefined }
			await askAndWait(page)
			await tap(page, 'Just looking')
			check('no text question: thanks straight away', (await page.locator('.sv p').textContent()) === QUESTION.thanks && (await page.locator('.sv input').count()) === 0)
			await ctx.close()
		}
	} finally {
		await browser.close()
		servers.stop()
	}
	console.log(`[${name}] ${passed} passed, ${failed} failed`)
	return failed
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const require = createRequire(import.meta.url)
	const name = process.argv[2] ?? 'chromium'
	const core = require('playwright-core')
	process.exitCode = (await run(name === 'webkit' ? core.webkit : core.chromium, name, process.argv[3])) > 0 ? 1 : 0
}
