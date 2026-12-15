// Survey popup: ask(id) puts one question over the page, once per person, and the answer lands in Usero.
// This entry ships on every page of the host site, so it is only the gate; ./survey/popup loads when a question shows.

import type { PluginContext, UseroPlugin } from '../plugin'

let ctx: PluginContext | undefined
let waiting: string | undefined
let busy = false
let hide: (() => void) | undefined
// Tried this page load, shown or not: a survey that is off, refused or cannot show here is not fetched again.
const asked = new Set<string>()

export function survey(): UseroPlugin {
	return {
		name: 'survey',
		onInit(c) {
			ctx = c
			if (waiting) void ask(waiting)
		},
		onDestroy(c) {
			if (ctx !== c) return
			ctx = undefined
			hide?.()
		},
	}
}

/** Shows a survey's question as a popup. Safe to call on every render: each person is asked once. */
export async function ask(id: string): Promise<void> {
	if (typeof document === 'undefined') return
	// Called before the widget mounted: asked as soon as it has.
	waiting = ctx ? undefined : id
	if (!ctx || busy || asked.has(id)) return
	busy = true
	asked.add(id)
	try {
		if (!seen(id)) {
			const url = `${ctx.baseUrl.replace(/\/$/, '')}/api/surveys/${encodeURIComponent(id)}?clientId=${encodeURIComponent(ctx.clientId)}`
			const [popup, res] = await Promise.all([
				import(/* webpackChunkName: "usero-survey" */ './survey/popup'),
				fetch(url),
			])
			const shown = res.ok && ctx ? popup.show(await res.json(), url, ctx) : undefined
			if (shown) {
				hide = shown
				seen(id, true)
			}
		}
	} catch {
		// Offline or blocked: never the host page's problem.
	}
	busy = false
}

function seen(id: string, mark?: boolean): boolean {
	const key = 'usero:survey:' + id
	try {
		if (mark) localStorage.setItem(key, '1')
		return localStorage.getItem(key) !== null
	} catch {
		return false
	}
}
