// The card above the recorder bar: one slot that says what matters now. Mic connecting, just went live, recording
// stopped and saving, not saved yet, the idle nudge, or the current task with a clear way to move on.

import { CLOCK_ICON_SVG, escapeHtml, MIC_ICON_SVG, type RecorderStore, TICK_SM_SVG } from './shared'

export type Action = [label: string, className: string, run: () => void]

export interface CardView {
	kind: 'connecting' | 'live' | 'saving' | 'error' | 'nudge' | 'task' | 'alldone'
	// Trusted markup only: static copy, icons, escaped task prompts.
	mark?: string
	kicker?: string
	title: string
	sub?: string
	actions?: Action[]
}

export function cardView(store: RecorderStore): CardView | null {
	const act = store.cardActions
	// The start dialog has the floor until it closes; the task card then comes in under it.
	if (!act || store.finishConfirmOpen || store.startDialog !== 'closed') return null
	const state = store.indicatorState
	if (state === 'finishing') return { kind: 'saving', mark: '<i></i>', title: 'Recording stopped', sub: 'Saving it now. Keep this page open.' }
	if (state === 'error' && store.stoppedAt !== null) {
		return { kind: 'error', mark: '!', title: 'Not saved yet', sub: 'Check your signal, then tap Retry.', actions: [['Retry', 'btn-primary', act.finish]] }
	}
	if (state === 'done' || state === 'error') return null
	if (store.card === 'connecting') return { kind: 'connecting', mark: MIC_ICON_SVG, title: 'Connecting your mic', sub: 'Wait a moment before you start talking.' }
	if (store.card === 'live') {
		return store.freshStart
			? { kind: 'live', mark: '<i></i>', title: "You're live", sub: 'Start talking. Say what you think as you go.' }
			: { kind: 'live', mark: '<i></i>', title: 'Recording again', sub: 'Carry on where you left off.' }
	}
	if (store.card === 'nudge') {
		return {
			kind: 'nudge', mark: CLOCK_ICON_SVG, title: 'Still testing?', sub: 'Recording is still on. Finish when you are done.',
			actions: [['Keep going', '', () => { store.card = 'none'; store.lastActiveAt = Date.now(); renderCard(store) }], ['Finish', 'btn-primary', act.finish]],
		}
	}
	const total = store.tasks.length
	if (total === 0 || !store.tasksPanelOpen) return null
	const hide: Action = ['Hide', 'btn-ghost', act.toggleTasks]
	if (store.taskIndex >= total) {
		return { kind: 'alldone', mark: TICK_SM_SVG, title: "That's every task", sub: 'Look around more if you like, then tap Finish.', actions: [hide, ['Finish', 'btn-primary', act.finish]] }
	}
	const task = store.tasks[store.taskIndex]
	return {
		kind: 'task',
		kicker: `Task ${store.taskIndex + 1} of ${total}`,
		title: escapeHtml(task?.prompt ?? ''),
		actions: [hide, [store.taskIndex === total - 1 ? 'Done' : 'Done, next task', 'btn-primary', act.nextTask]],
	}
}

export function renderCard(store: RecorderStore): void {
	const card = store.indicatorRoot?.querySelector<HTMLElement>('.card')
	if (!card) return
	const view = cardView(store)
	card.hidden = !view
	// Same content: leave the DOM alone so the entrance animation and focus don't replay.
	const key = view ? `${view.kind}|${view.kicker ?? ''}|${view.title}` : ''
	if (card.getAttribute('data-key') === key) return
	card.setAttribute('data-key', key)
	if (!view) return
	card.setAttribute('data-kind', view.kind)
	card.innerHTML =
		(view.mark ? `<span class="mark" aria-hidden="true">${view.mark}</span>` : '') +
		(view.kicker ? `<p class="k">${view.kicker}</p>` : '') +
		`<p class="t">${view.title}</p>` +
		(view.sub ? `<p class="s">${view.sub}</p>` : '')
	if (!view.actions) return
	const row = document.createElement('div')
	row.className = 'acts'
	appendButtons(row, view.actions)
	card.appendChild(row)
}

export function appendButtons(row: HTMLElement, actions: Action[]): void {
	for (const [label, className, run] of actions) {
		const btn = document.createElement('button')
		btn.type = 'button'
		btn.className = `btn ${className}`
		btn.textContent = label
		btn.onclick = run
		row.appendChild(btn)
	}
}
