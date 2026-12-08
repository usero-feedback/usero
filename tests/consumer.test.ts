// This file is a consumer-perspective type smoke test. It is NOT part of
// the published package (npmignored). Running `npx tsc --noEmit` against
// it confirms that the `exports` map resolves correctly for both entries
// and that the published .d.ts files type-check from the outside.

import { initUseroFeedbackWidget } from '@usero/sdk'
import { boardUrl } from '@usero/sdk/board'
import type { BoardUrlOptions } from '@usero/sdk/board'
import { shopifyRedact, shopifyUninstalled } from '@usero/sdk/shopify'
import type { ShopifyEventResult } from '@usero/sdk/shopify'
import type {
	FeedbackWidgetProps,
	UseroPlugin,
	UseroWidgetHandle,
} from '@usero/sdk'
import { sessionReplay } from '@usero/sdk/plugins/session-replay'
import { UseroFeedbackWidget } from '@usero/sdk/react'
import type {
	FeedbackWidgetProps as ReactProps,
	UseroFeedbackWidgetHandle,
} from '@usero/sdk/react'
import { sessionReplay as sessionReplayCanonical } from '@usero/sdk/replay'
import type { SessionReplayInstance } from '@usero/sdk/replay'
import { useSessionReplay } from '@usero/sdk/replay/react'
import { createUseroFeedback } from '@usero/sdk/headless'
import type {
	ScreenshotData,
	SubmissionResponse,
	SubmitFeedbackPayload,
	UseroFeedbackController,
} from '@usero/sdk/headless'
import { useUseroFeedback } from '@usero/sdk/headless/react'

declare const propsA: FeedbackWidgetProps
declare const propsB: ReactProps

const handle: UseroWidgetHandle = initUseroFeedbackWidget(propsA)
handle.destroy()
handle.open()
handle.close()
const ready: Promise<void> = handle.whenReady()
void ready

// boardUrl resolves from its own subpath.
const prefillLink: string = boardUrl({ board: 'acme', fields: { Plan: 'Pro', Seats: 5 }, email: 'a@example.com' })
void prefillLink
void ({ board: 'acme', path: 'home', baseUrl: 'https://feedback.acme.com' } satisfies BoardUrlOptions)

// Shopify webhook helpers resolve from their server-only subpath; payload takes whatever authenticate.webhook returns.
declare const webhookPayload: Record<string, unknown>
declare const serverKeyFromEnv: string | undefined
const uninstalled: Promise<ShopifyEventResult> = shopifyUninstalled({
	shop: 'bloom.myshopify.com',
	payload: webhookPayload,
	key: serverKeyFromEnv,
})
void uninstalled
void shopifyRedact({ shop: 'bloom.myshopify.com', key: undefined, apiUrl: 'https://usero.io' })

// Just reference the React export to ensure the module + its type re-exports resolve.
const _component: typeof UseroFeedbackWidget = UseroFeedbackWidget
void _component
void propsB

// Privacy options type-check on both entry points, and the React ref
// handle exposes open()/close() for the hideTrigger use case.
declare const propsWithPrivacy: FeedbackWidgetProps
void ({ ...propsWithPrivacy, hideTrigger: true, disablePageContext: true } satisfies FeedbackWidgetProps)

// Launcher options type-check, including the 'none' replacement for hideTrigger.
void ({ ...propsWithPrivacy, launcherType: 'button', launcherLabel: 'Report a bug' } satisfies FeedbackWidgetProps)
void ({
	...propsWithPrivacy,
	submitLabel: 'Send',
	customCss: '[part~=submit] { border-radius: 4px; }',
	theme: { primary: '#ff7a00', buttonStyle: 'flat' },
} satisfies FeedbackWidgetProps)
void ({ ...propsWithPrivacy, launcherType: 'button', launcherIcon: '🐛' } satisfies ReactProps)
void ({ ...propsWithPrivacy, launcherType: 'none' } satisfies ReactProps)
declare const widgetHandle: UseroFeedbackWidgetHandle
widgetHandle.open()
widgetHandle.close()

// Plugin contract resolves through the public export and the session-replay
// subpath returns a UseroPlugin instance.
const replay: UseroPlugin = sessionReplay({
	startAfterMs: 3000,
	sampleRate: 1,
	chunkSeconds: 10,
})
void replay

// The canonical `@usero/sdk/replay` subpath returns the dual-mode instance:
// usable as a widget plugin AND startable standalone.
const standalone: SessionReplayInstance = sessionReplayCanonical({
	clientId: 'client_123',
	sampleRate: 1,
	getUser: () => ({ id: 'u1', email: 'u1@example.com' }),
})
standalone.start()
standalone.stop()
const asPlugin: UseroPlugin = standalone
void asPlugin

// Both subpaths expose the same factory type.
const sameFactory: typeof sessionReplayCanonical = sessionReplay
void sameFactory

// The React hook subpath resolves and requires clientId at the type level.
const _hook: typeof useSessionReplay = useSessionReplay
void _hook

// The headless subpath exposes the full custom-UI surface with types.
const controller: UseroFeedbackController = createUseroFeedback({
	clientId: 'client_123',
	apiUrl: 'https://usero.io',
	environment: 'staging',
	metadata: { plan: 'pro' },
	plugins: [sessionReplayCanonical()],
	getUser: () => ({ id: 'u1', email: 'u1@example.com' }),
})
const submitResult: Promise<SubmissionResponse> = controller.submit({
	rating: 4,
	comment: 'great',
	userEmail: 'u1@example.com',
	screenshots: [] as ScreenshotData[],
	metadata: { from: 'modal' },
})
void submitResult
declare const screenshotFile: File
const uploaded: Promise<ScreenshotData> = controller.uploadScreenshot(screenshotFile)
void uploaded
controller.identify({ id: 'u1', displayName: 'U One' })
controller.identify(null)
declare const shadow: ShadowRoot
controller.notifyShadowMount(shadow)
const headlessReady: Promise<void> = controller.whenReady()
void headlessReady
controller.destroy()
const payload: SubmitFeedbackPayload = { comment: 'typed payload' }
void payload

// The headless React hook subpath resolves and returns the same controller
// shape.
const _headlessHook: typeof useUseroFeedback = useUseroFeedback
void _headlessHook
