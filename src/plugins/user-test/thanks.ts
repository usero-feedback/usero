// Finished-screen overlays for the user-test plugin: complete (with payout and wrap-up note), ended early, and
// "this session ended". Rendered into the recorder's shadow root; styles live in thanks-css.ts.

import {
	CLOCK_ICON_SVG,
	type EndedEarlyCopy,
	escapeHtml,
	FLAG_ICON_SVG,
	SPARK_ICON_SVG,
	type ThanksOptions,
	TICK_ICON_SVG,
	TICK_SM_SVG,
} from './shared'
import { appendSurveySection } from './survey'

function isValidEmail(value: string): boolean {
	// Pragmatic check; the server re-validates with zod .email().
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function overlayWithCard(root: ShadowRoot): HTMLElement {
	const overlay = document.createElement('div')
	overlay.className = 'thanks'
	overlay.setAttribute('role', 'dialog')
	overlay.setAttribute('aria-modal', 'true')
	const card = document.createElement('div')
	card.className = 'thanks-card'
	overlay.appendChild(card)
	root.appendChild(overlay)
	return card
}

export function showThanksScreen(root: ShadowRoot, opts: ThanksOptions): void {
	const card = overlayWithCard(root)
	// Ended-early branch: warmer, non-punishing, keep Resume primary.
	if (opts.payment && !opts.payment.qualified) {
		renderEndedEarly(card, opts)
		return
	}
	// Complete branch (also the fallback when payment is null: a clean "saved" confirmation, no payout block).
	renderComplete(card, opts)
}

// Resume found the session already closed (409/410 on adopt): one calm message, no actions. Earlier uploads were
// finalised server-side, so "your earlier responses were saved" is true.
export function showSessionEndedScreen(root: ShadowRoot): void {
	// Don't stack a second overlay if a thanks/ended screen is already up.
	if (root.querySelector('.thanks')) return
	const card = overlayWithCard(root)
	const head = document.createElement('div')
	head.className = 'head'
	head.innerHTML = `
		<div class="check ended" aria-hidden="true">${FLAG_ICON_SVG}</div>
		<h2>This test session ended</h2>
		<p class="lede">Thanks for taking part. Your earlier responses were saved. You can close this tab.</p>
	`
	card.appendChild(head)
}

interface CheckRow { label: string; done: boolean }

// Verified-checks list: `done` rows get the green tick, a pending row the hollow dot and muted text.
function checksList(rows: CheckRow[]): string {
	const items = rows
		.map(r => {
			const icClass = r.done ? 'ic done' : 'ic todo'
			const icon = r.done ? TICK_SM_SVG : ''
			return `<li><span class="${icClass}" aria-hidden="true">${icon}</span><span>${escapeHtml(r.label)}</span></li>`
		})
		.join('')
	return `<ul class="checks">${items}</ul>`
}

function renderComplete(card: HTMLElement, opts: ThanksOptions): void {
	const payment = opts.payment
	const reward = payment?.reward ?? null
	const total = payment?.tasksTotal ?? 0
	const done = payment?.tasksDone ?? 0
	const rows: CheckRow[] = [
		{ label: 'Recording stopped and saved', done: true },
		{ label: 'Screen replay uploaded', done: true },
	]
	// Only claim tasks the server counted; otherwise a quiet, pending row after the verified ones.
	if (total && done >= total) rows.unshift({ label: total === 1 ? '1 task completed' : `All ${total} tasks completed`, done: true })
	else if (total) rows.push({ label: done ? `${done} of ${total} tasks ticked` : `${total} task${total === 1 ? '' : 's'} sent for review`, done: false })

	const head = document.createElement('div')
	head.className = 'head'
	const lede = reward
		? opts.survey
			? `We have your recording. One quick question, then confirm where to send your ${escapeHtml(reward)}.`
			: `We have your recording. Confirm where to send your ${escapeHtml(reward)} and the team will review it shortly.`
		: `We have your recording. ${opts.survey ? 'One quick question before you go.' : 'Thanks for taking the time to walk us through it.'}`
	head.innerHTML = `
		<div class="check ok" aria-hidden="true">${TICK_ICON_SVG}</div>
		<h2>You're done.</h2>
		<p class="lede">${lede}</p>
		${checksList(rows)}
	`
	card.appendChild(head)

	// The survey sits before the payout and replaces the wrap-up note; no reward (unpaid test, older server) means no payout.
	if (opts.survey) appendSurveySection(card, opts, opts.survey)
	if (reward) renderPayout(card, opts, reward, payment?.payoutEmail ?? null)
	else if (!opts.survey) appendNoteSection(card, opts, 'Your session was saved. Anything you would add?')
}

// Payout capture: one-tap default to the sign-up email, a quieter expander for a different one.
function renderPayout(card: HTMLElement, opts: ThanksOptions, reward: string, defaultEmail: string | null): void {
	const wrap = document.createElement('div')
	wrap.className = 'payout'

	const haveDefault = !!defaultEmail && isValidEmail(defaultEmail)
	const amount = escapeHtml(reward)

	wrap.innerHTML = `
		<p class="payout-q">Where should we send ${amount}?</p>
		<button type="button" class="pay-primary" ${haveDefault ? '' : 'hidden'}>
			Send <span class="amt">${amount}</span>${haveDefault ? ` to ${escapeHtml(defaultEmail ?? '')}` : ''}
		</button>
		<button type="button" class="pay-alt">${haveDefault ? 'Use a different email' : 'Add your payout email'}</button>
		<div class="pay-edit" ${haveDefault ? 'hidden' : ''}>
			<label class="pay-label" for="usero-payout-email">Payout email</label>
			<input id="usero-payout-email" class="pay-input" type="email" inputmode="email"
				autocomplete="email" placeholder="you@example.com" value="${haveDefault ? '' : escapeHtml(defaultEmail ?? '')}" />
		</div>
		<p class="pay-eta">Reward arrives within about 2 days of the team reviewing it.</p>
	`
	card.appendChild(wrap)

	const primary = wrap.querySelector<HTMLButtonElement>('.pay-primary')
	const altLink = wrap.querySelector<HTMLButtonElement>('.pay-alt')
	const editBox = wrap.querySelector<HTMLElement>('.pay-edit')
	const emailInput = wrap.querySelector<HTMLInputElement>('.pay-input')
	if (!primary || !altLink || !editBox || !emailInput) return

	const confirm = async (destination: string | null): Promise<void> => {
		primary.disabled = true
		altLink.style.pointerEvents = 'none'
		const ok = await opts.onPayout(destination)
		// Whatever the network outcome, the session is payable (server defaults to
		// the sign-up email). Move the participant forward rather than trapping them.
		wrap.remove()
		// The one-tap button only shows with a default email, so there is always an address here.
		const sentMsg = `${reward} is set to go to ${destination ?? defaultEmail}.`
		const note = ok ? sentMsg : `${sentMsg} (We will retry sending the details.)`
		if (!opts.survey) return appendNoteSection(card, opts, `${note} Anything you would add before you go?`)
		const end = document.createElement('p')
		end.className = 'end-sent'
		end.textContent = `${note} You're all set.`
		card.appendChild(end)
	}

	// One-tap default path.
	primary.addEventListener('click', () => { void confirm(null) })

	// Expander: reveal the email field, focus it, submit on Enter.
	const openEditor = (): void => {
		primary.hidden = true
		altLink.hidden = true
		editBox.hidden = false
		// Append a confirm button under the input on first open.
		if (!editBox.querySelector('.pay-confirm')) {
			const btn = document.createElement('button')
			btn.type = 'button'
			btn.className = 'pay-primary pay-confirm'
			btn.style.marginTop = '12px'
			btn.textContent = `Send ${reward} here`
			editBox.appendChild(btn)
			btn.addEventListener('click', () => void submitEmail())
		}
		window.requestAnimationFrame(() => emailInput.focus({ preventScroll: true }))
	}

	const submitEmail = async (): Promise<void> => {
		const value = emailInput.value.trim().toLowerCase()
		if (!isValidEmail(value)) {
			emailInput.focus()
			emailInput.style.borderColor = '#dc2626'
			return
		}
		await confirm(value)
	}

	altLink.addEventListener('click', openEditor)
	emailInput.addEventListener('input', () => { emailInput.style.borderColor = '' })
	emailInput.addEventListener('keydown', e => {
		if (e.key === 'Enter') { e.preventDefault(); void submitEmail() }
	})
}

// Older servers send no copy; they only hold short or silent sessions, so this stays generic.
const ENDED_EARLY_FALLBACK: EndedEarlyCopy = {
	title: 'This session was a bit short',
	lede: 'This test needs a longer recording than this one. You can pick up where you left off.',
	resumeNote: 'Keep talking through what you see and do as you go.',
	resumeLabel: 'Resume where I left off',
	exitLabel: 'End here and send it for review',
	exitAcknowledgement: 'Thanks for giving it a go. The researcher will look over your session and decide what happens next. You can close this tab now.',
}

function renderEndedEarly(card: HTMLElement, opts: ThanksOptions): void {
	const copy = opts.payment?.exit ?? ENDED_EARLY_FALLBACK

	const head = document.createElement('div')
	head.className = 'head'
	head.innerHTML = `
		<div class="check early" aria-hidden="true">${CLOCK_ICON_SVG}</div>
		<h2>${escapeHtml(copy.title)}</h2>
		<p class="lede">${escapeHtml(copy.lede)}</p>
	`
	card.appendChild(head)

	const note = document.createElement('div')
	note.className = 'early-note'
	note.innerHTML = `${SPARK_ICON_SVG}<span><strong style="font-weight:600">Resume the test.</strong> ${escapeHtml(copy.resumeNote)}</span>`
	card.appendChild(note)

	const actions = document.createElement('div')
	actions.className = 'early-actions'
	const resume = document.createElement('button')
	resume.type = 'button'
	resume.className = 'resume-btn'
	resume.textContent = copy.resumeLabel
	const exit = document.createElement('button')
	exit.type = 'button'
	exit.className = 'exit-btn'
	exit.textContent = copy.exitLabel
	actions.appendChild(resume)
	actions.appendChild(exit)
	card.appendChild(actions)

	resume.addEventListener('click', () => {
		const overlay = card.closest('.thanks')
		if (overlay instanceof HTMLElement) overlay.remove()
		opts.onResume()
	})
	exit.addEventListener('click', () => {
		card.innerHTML = ''
		const sent = document.createElement('p')
		sent.className = 'end-sent'
		sent.textContent = copy.exitAcknowledgement
		card.appendChild(sent)
	})
}

// Wrap-up note when there is no survey: Cmd/Ctrl+Enter to send, retry on failure, skip allowed.
function appendNoteSection(card: HTMLElement, opts: ThanksOptions, prompt: string): void {
	const section = document.createElement('div')
	section.className = 'note-section'

	const form = document.createElement('form')
	form.noValidate = true
	form.innerHTML = `
		<label class="end-label" for="usero-end-note">${escapeHtml(prompt)}</label>
		<textarea
			id="usero-end-note"
			class="end-textarea"
			rows="3"
			placeholder="Confusing bits, things you liked, what you'd change..."
		></textarea>
		<div class="end-actions">
			<button type="button" class="skip">Skip</button>
			<button type="submit" class="primary">Send feedback</button>
		</div>
		<p class="end-hint">Cmd or Ctrl plus Enter to send. Either button is fine.</p>
	`
	section.appendChild(form)
	card.appendChild(section)

	const ta = form.querySelector<HTMLTextAreaElement>('#usero-end-note')
	const skipBtn = form.querySelector<HTMLButtonElement>('button.skip')
	if (!ta || !skipBtn) return

	const swapToSent = (message: string): void => {
		section.remove()
		const sent = document.createElement('p')
		sent.className = 'end-sent'
		sent.textContent = message
		card.appendChild(sent)
	}

	const showError = (message: string): void => {
		form.querySelector('.end-error')?.remove()
		const err = document.createElement('p')
		err.className = 'end-error'
		err.textContent = message
		err.setAttribute('role', 'alert')
		form.appendChild(err)
	}

	const submit = async (): Promise<void> => {
		const text = ta.value.trim()
		ta.disabled = true
		skipBtn.disabled = true
		const submitBtn = form.querySelector<HTMLButtonElement>('button.primary')
		if (submitBtn) submitBtn.disabled = true
		if (text) {
			try {
				await Promise.race([
					Promise.resolve(opts.onSubmitNote(text)),
					new Promise<never>((_, reject) => {
						window.setTimeout(() => reject(new Error('timeout')), 30000)
					}),
				])
				swapToSent('Thanks. You can close this tab.')
			} catch {
				ta.disabled = false
				skipBtn.disabled = false
				if (submitBtn) submitBtn.disabled = false
				showError("Couldn't save your note. Try again?")
			}
		} else {
			opts.onSkip()
			swapToSent('All set. You can close this tab.')
		}
	}

	form.addEventListener('submit', e => { e.preventDefault(); void submit() })
	skipBtn.addEventListener('click', () => { ta.value = ''; void submit() })
	ta.addEventListener('keydown', e => {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault()
			void submit()
		}
	})

	window.requestAnimationFrame(() => { ta.focus({ preventScroll: true }) })
}
