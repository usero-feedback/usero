// Script-tag `Usero.sessionReplay()`: a stand-in that imports the ESM replay build (and through it rrweb) only once used.
import type { SessionReplayInstance, SessionReplayOptions } from './replay'

declare const __USERO_SDK_VERSION__: string

interface ReplayModule {
	sessionReplay: (options?: SessionReplayOptions) => SessionReplayInstance
}

const isReplayModule = (mod: unknown): mod is ReplayModule =>
	typeof mod === 'object' && mod !== null && 'sessionReplay' in mod && typeof mod.sessionReplay === 'function'

export function sessionReplay(options?: SessionReplayOptions): SessionReplayInstance {
	let real: SessionReplayInstance | undefined
	let pending: Promise<SessionReplayInstance> | undefined
	// Set by stop() or onDestroy() so a load still in flight never starts recording.
	let halted = false
	const load = (): Promise<SessionReplayInstance> =>
		(pending ??= import(`https://unpkg.com/@usero/sdk@${__USERO_SDK_VERSION__}/dist/replay.js`).then((mod: unknown) => {
			if (!isReplayModule(mod)) throw new Error('bad replay module')
			return (real = mod.sessionReplay(options))
		}))
	const whenLoaded = (run: (replay: SessionReplayInstance) => void): void => {
		halted = false
		void load().then(replay => halted || run(replay))
	}

	return {
		name: 'session-replay',
		onInit: ctx => whenLoaded(replay => void replay.onInit?.(ctx)),
		// Synchronous like the real plugin: before the module loads there is no recording to link.
		onFeedbackSubmit: (ctx, submission) => real?.onFeedbackSubmit?.(ctx, submission),
		afterFeedbackSubmit: (ctx, outcome) => void load().then(replay => replay.afterFeedbackSubmit?.(ctx, outcome)),
		onDestroy: ctx => {
			halted = true
			real?.onDestroy?.(ctx)
		},
		start: () => whenLoaded(replay => replay.start()),
		stop: () => {
			halted = true
			real?.stop()
		},
	}
}
