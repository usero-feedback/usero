// One recorder per session across tabs, so two tabs never record into the same chunk numbers. Web Locks where
// present, else a localStorage heartbeat the holder refreshes with every chunk.

import type { RecorderStore } from './shared'

const KEY = 'usero:user-test:mic'

export const randomId = (): string => Math.random().toString(36).slice(2, 12)

// Storage blocked reads as free and writes are dropped: the tab records, the pre-lease behaviour.
function beatStore(value?: string | null): string {
	try {
		if (value === null) window.localStorage?.removeItem(KEY)
		else if (value) window.localStorage?.setItem(KEY, value)
		return window.localStorage?.getItem(KEY) ?? ''
	} catch {
		return ''
	}
}

// Resolves true once this tab holds the mic, false if the wait was given up. onWait runs if another tab holds it.
export function acquireMicLease(store: RecorderStore, onWait: () => void): Promise<boolean> {
	const sid = store.sessionId
	if (!sid) return Promise.resolve(true)
	if (store.lease) return store.lease.ready
	let release = (): void => {}
	let beat = (): void => {}
	let done = false
	const ready = new Promise<boolean>(resolve => {
		const waiting = setTimeout(onWait, 200)
		const settle = (ok: boolean): void => {
			clearTimeout(waiting)
			if (!done) resolve(ok)
			done = true
		}
		const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
		if (locks?.request) {
			const abort = new AbortController()
			release = (): void => {
				settle(false)
				abort.abort()
			}
			locks
				.request(`${KEY}:${sid}`, { signal: abort.signal }, () => {
					if (done) return undefined
					settle(true)
					return new Promise<void>(r => (release = r))
				})
				.catch(() => settle(false))
			return
		}
		const id = randomId()
		const staleMs = Math.max(15_000, store.options.chunkSeconds * 3000)
		let timer: ReturnType<typeof setTimeout> | undefined
		const take = (): void => {
			const [s, l, at] = beatStore().split(' ')
			if (s === sid && l !== id && Date.now() - Number(at) < staleMs) {
				timer = setTimeout(take, 1000)
				return
			}
			beat = (): void => void beatStore(`${sid} ${id} ${Date.now()}`)
			beat()
			release = (): void => void (beatStore().split(' ')[1] === id && beatStore(null))
			settle(true)
		}
		release = (): void => {
			clearTimeout(timer)
			settle(false)
		}
		take()
	})
	store.lease = { ready, beat: () => beat(), release: () => release() }
	return ready
}

// Give the mic up once the recorder's trailing chunk has its number, so the next holder can't reuse it.
export function releaseMicLease(store: RecorderStore): void {
	const lease = store.lease
	if (!lease) return
	store.lease = null
	void (store.recorderStopped ?? Promise.resolve()).then(lease.release)
}
