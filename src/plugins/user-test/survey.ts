// Post-test survey in the finish card: one tap saves the score, then an optional reason. Never gates the payout.
import type { ThanksOptions, UserTestSurveyAnswer, UserTestSurveyConfig } from './shared'

// Reuses the card's .end-* classes and colour variables.
export const SURVEY_CSS = `
	.sv { margin-top: 22px; padding-top: 20px; border-top: 1px solid var(--line); }
	.sv-q { margin: 0 0 12px; font-size: 15px; line-height: 1.4; font-weight: 600; }
	.sv-scale { display: flex; flex-wrap: wrap; justify-content: center; margin: 0 -2px; }
	.sv-scale button {
		flex: 0 0 calc(100% / var(--n)); box-sizing: border-box; min-width: 0; padding: 2px;
		appearance: none; border: 0; background: none; cursor: pointer; font: inherit; color: var(--t3);
	}
	.sv-scale span {
		display: grid; place-items: center; height: 44px; border-radius: 12px;
		background: var(--soft); box-shadow: inset 0 0 0 1px var(--edge);
		font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums;
		transition: background 0.15s ease, box-shadow 0.15s ease, color 0.15s ease, transform 0.12s ease;
	}
	.sv-scale button:hover span { background: var(--bg); box-shadow: inset 0 0 0 1px var(--hov); }
	.sv-scale button:active span { transform: scale(0.94); }
	.sv-scale button:focus-visible { outline: none; }
	.sv-scale button:focus-visible span { outline: 2px solid #ea580c; outline-offset: 2px; }
	.sv-scale.picked span { color: var(--t6); }
	.sv-scale button[aria-checked="true"] span {
		background: #ea580c; color: #fff; transform: translateY(-1px); box-shadow: 0 6px 14px rgba(234, 88, 12, 0.32);
	}
	.sv-ends { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; font-size: 12px; color: var(--t5); }
	.sv-ends b { display: none; font-weight: 600; color: var(--t4); }
	.sv-scale[data-long] + .sv-ends b { display: inline; }
	@media (pointer: fine) and (min-width: 480px) {
		.sv-scale[data-long] button { flex-basis: calc(100% / var(--m)); }
		.sv-scale[data-long] span { height: 40px; font-size: 14px; border-radius: 10px; }
		.sv-scale[data-long] + .sv-ends b { display: none; }
	}
	@media (pointer: coarse) { .sv .end-hint { visibility: hidden; } }
	.sv .end-actions { align-items: center; }
	.sv .end-actions button { flex: 0 0 auto; padding: 10px 22px; }
	.sv .end-hint { margin: 0 auto 0 0; text-align: left; }
	.has-sv .lede { margin-bottom: 14px; }
	.has-sv .checks { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 16px; border: 0; background: none; }
	.has-sv .checks li { border: 0; padding: 0; gap: 6px; font-size: 13px; color: var(--t4); }
	.has-sv .checks .ic { width: 16px; height: 16px; }
	.sv-more { margin-top: 18px; animation: pop-in 0.2s ease-out; }
	.sv-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
	@media (prefers-reduced-motion: reduce) { .sv-more { animation: none; } .sv-scale span { transition: none; } }
`

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

// A click or tap saves now; arrow keys save once the sweep stops. A pending save flushes on pagehide.
export function scoreSaver(save: () => void, delayMs = 350): { now: () => void; later: () => void; cancel: () => void } {
	let timer = 0
	const cancel = (): void => {
		window.clearTimeout(timer)
		timer = 0
	}
	const now = (): void => {
		cancel()
		save()
	}
	window.addEventListener('pagehide', () => timer && now())
	return {
		now,
		cancel,
		later: () => {
			cancel()
			timer = window.setTimeout(now, delayMs)
		},
	}
}

export function appendSurveySection(card: HTMLElement, opts: ThanksOptions, survey: UserTestSurveyConfig): void {
	const { min, max, followUpLabel } = survey
	const count = max - min + 1
	const long = count > 7
	const section = document.createElement('div')
	section.className = 'sv'
	card.classList.add('has-sv')
	let nums = ''
	for (let v = min; v <= max; v++) nums += `<button type="button" role="radio" aria-checked="false"><span>${v}</span></button>`
	section.innerHTML = `<style>${SURVEY_CSS}</style><p class="sv-q" id="usero-sv-q"></p>
<div class="sv-scale" role="radiogroup" aria-labelledby="usero-sv-q" aria-describedby="usero-sv-ends" style="--n:${long ? 6 : count};--m:${count}"${long ? ' data-long' : ''}>${nums}</div>
<div class="sv-ends" id="usero-sv-ends"><span><b>${min}</b> </span><span> <b>${max}</b></span></div>
<form class="sv-more" hidden><label class="end-label" for="usero-sv-why"></label><textarea id="usero-sv-why" class="end-textarea" rows="3"></textarea>
<div class="end-actions"><p class="end-hint">Cmd or Ctrl plus Enter to send</p><button type="submit">Send</button></div></form>
<p class="end-error" role="alert" hidden></p><span class="sv-live" aria-live="polite"></span>`
	card.appendChild(section)

	const $ = <T extends Element>(css: string): T | null => section.querySelector<T>(css)
	const q = $<HTMLElement>('.sv-q')
	const ends = $<HTMLElement>('.sv-ends')
	const form = $<HTMLFormElement>('form')
	const label = $<HTMLLabelElement>('label')
	const ta = $<HTMLTextAreaElement>('textarea')
	const send = $<HTMLButtonElement>('form button')
	const err = $<HTMLElement>('.end-error')
	const live = $<HTMLElement>('.sv-live')
	if (!q || !ends || !form || !label || !ta || !send || !err || !live) return
	q.textContent = survey.question
	ends.firstElementChild?.append(survey.minLabel ?? '')
	ends.lastElementChild?.prepend(survey.maxLabel ?? '')
	if (!survey.minLabel && !survey.maxLabel) ends.remove()
	label.textContent = followUpLabel
	ta.placeholder = survey.followUpPlaceholder ?? ''
	const buttons = Array.from(section.querySelectorAll<HTMLButtonElement>('.sv-scale button'))

	let score = -1
	let latest: UserTestSurveyAnswer | null = null
	let chain: Promise<unknown> = Promise.resolve()
	// One serial chain, and a queued answer is skipped once a newer one exists, so the last answer always lands last.
	const save = (answer: UserTestSurveyAnswer): Promise<unknown> => {
		latest = answer
		err.hidden = true
		chain = chain.catch(() => {}).then(() => (latest === answer ? opts.onSubmitSurvey(answer) : undefined))
		return chain
	}
	const fail = (text: string): void => {
		err.textContent = text
		err.hidden = false
	}
	const done = (text: string): void => {
		form.remove()
		const p = document.createElement('p')
		p.className = 'end-sent'
		p.textContent = text
		section.insertBefore(p, err)
	}
	const saveScore = (): void => {
		const reason = latest?.reason
		const answer = reason ? { score, reason } : { score }
		save(answer).then(
			() => {
				if (latest !== answer) return
				live.textContent = 'Answer saved'
				if (!followUpLabel) done('Saved. Thanks.')
			},
			() => latest === answer && fail("Couldn't save your answer. Choose a number again to retry."),
		)
	}
	const saver = scoreSaver(saveScore)
	const submit = async (): Promise<void> => {
		const reason = ta.value.trim()
		if (!reason) return ta.focus()
		saver.cancel()
		ta.disabled = send.disabled = true
		try {
			await save({ score, reason })
			done('Sent. Thanks, that helps.')
		} catch {
			ta.disabled = send.disabled = false
			fail("Couldn't send that. Try again.")
		}
	}
	const pick = (i: number, arrow?: boolean): void => {
		buttons.forEach((b, j) => {
			b.setAttribute('aria-checked', String(i === j))
			b.tabIndex = i === j ? 0 : -1
		})
		section.querySelector('.sv-scale')?.classList.add('picked')
		score = min + i
		if (followUpLabel) form.hidden = false
		if (arrow) saver.later()
		else saver.now()
	}

	buttons.forEach((b, i) => {
		b.tabIndex = i ? -1 : 0
		b.addEventListener('click', () => pick(i))
		b.addEventListener('keydown', e => {
			const step = STEPS[e.key]
			if (!step) return
			e.preventDefault()
			const next = Math.min(Math.max(i + step, 0), count - 1)
			pick(next, true)
			buttons[next]?.focus()
		})
	})
	form.addEventListener('submit', e => {
		e.preventDefault()
		void submit()
	})
	ta.addEventListener('keydown', e => {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault()
			void submit()
		}
	})
}
