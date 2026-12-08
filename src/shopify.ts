// Server-only helpers for Shopify app developers: forward app/uninstalled and shop/redact to Usero.
// Contract: POST /api/shopify/events (docs/SHOPIFY-APP-EVENTS.md in the Usero repo). No browser globals.

export interface ShopifyUninstalledOptions {
	/** The shop from `authenticate.webhook(request)`, `<handle>.myshopify.com`. */
	shop: string
	/** The webhook payload. Only `name`, `plan_name` and `country_code` are sent; the rest never leaves your server. */
	payload?: unknown
	/** Your Usero server key (`usk_...`), e.g. `process.env.USERO_SERVER_KEY`. */
	key: string | undefined
	/** Where Usero is served, default `https://usero.io`. */
	apiUrl?: string
}

export interface ShopifyRedactOptions {
	/** The shop from the shop/redact webhook, `<handle>.myshopify.com`. */
	shop: string
	/** Your Usero server key (`usk_...`), e.g. `process.env.USERO_SERVER_KEY`. */
	key: string | undefined
	/** Where Usero is served, default `https://usero.io`. */
	apiUrl?: string
}

export interface ShopifyEventResult {
	/** True when Usero accepted the event (2xx, a duplicate retry included). */
	ok: boolean
	/** Usero's HTTP status, absent when no response came back. */
	status?: number
	/** Why it failed: Usero's error message, or `missing_key`, `bad_shop`, `timeout`, `network`. */
	error?: string
}

type ShopifyEventBody = {
	type: 'app_uninstalled' | 'shop_redact'
	shop: string
	shopName?: string
	shopifyPlan?: string
	countryCode?: string
}

export const DEFAULT_SHOPIFY_API_URL = 'https://usero.io'
const TIMEOUT_MS = 1500
const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/

let warnedMissingKey = false

function warn(message: string): void {
	try {
		console.warn(`[usero] ${message}`)
	} catch {
		// Logging must never break the webhook handler.
	}
}

function normalizeShop(shop: unknown): string | null {
	if (typeof shop !== 'string') return null
	const value = shop
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, '')
		.replace(/\/+$/, '')
	return value.length <= 255 && SHOP_RE.test(value) ? value : null
}

function text(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined
	const trimmed = value.trim()
	return trimmed === '' ? undefined : trimmed.slice(0, max)
}

function readField(payload: unknown, field: string): unknown {
	if (payload === null || typeof payload !== 'object') return undefined
	const value: unknown = Object.getOwnPropertyDescriptor(payload, field)?.value
	return value
}

// The three fields Usero takes, shaped to pass its strict schema so one odd value never loses the event.
function pickPayload(payload: unknown): Pick<ShopifyEventBody, 'shopName' | 'shopifyPlan' | 'countryCode'> {
	const picked: Pick<ShopifyEventBody, 'shopName' | 'shopifyPlan' | 'countryCode'> = {}
	const shopName = text(readField(payload, 'name'), 200)
	const shopifyPlan = text(readField(payload, 'plan_name'), 80)
	const country = text(readField(payload, 'country_code'), 3)
	if (shopName !== undefined) picked.shopName = shopName
	if (shopifyPlan !== undefined) picked.shopifyPlan = shopifyPlan
	if (country !== undefined && /^[A-Za-z]{2}$/.test(country)) picked.countryCode = country.toUpperCase()
	return picked
}

async function errorMessage(response: Response): Promise<string> {
	try {
		const body: unknown = await response.json()
		const error = readField(body, 'error')
		return typeof error === 'string' ? error : `HTTP ${response.status}`
	} catch {
		return `HTTP ${response.status}`
	}
}

async function send(body: ShopifyEventBody, key: string | undefined, apiUrl: string | undefined): Promise<ShopifyEventResult> {
	if (typeof key !== 'string' || key.trim() === '') {
		if (!warnedMissingKey) {
			warnedMissingKey = true
			warn('No server key, so Shopify events are not sent. Set USERO_SERVER_KEY from the Shopify app card in Usero.')
		}
		return { ok: false, error: 'missing_key' }
	}
	const base = (apiUrl ?? DEFAULT_SHOPIFY_API_URL).trim().replace(/\/+$/, '')
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
	try {
		const response = await fetch(`${base}/api/shopify/events`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${key.trim()}`, 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
			signal: controller.signal,
		})
		if (response.ok) return { ok: true, status: response.status }
		const error = await errorMessage(response)
		const hint =
			response.status === 401
				? ' Check USERO_SERVER_KEY, or rotate the key in the Shopify app card.'
				: response.status === 429
					? ' Over 60 events a minute for this key.'
					: ''
		warn(`Usero refused the ${body.type} event for ${body.shop} (${response.status}): ${error}.${hint}`)
		return { ok: false, status: response.status, error }
	} catch (err) {
		const timedOut = controller.signal.aborted
		warn(`Could not send the ${body.type} event for ${body.shop}: ${timedOut ? 'timed out after 1.5 s' : String(err)}`)
		return { ok: false, error: timedOut ? 'timeout' : 'network' }
	} finally {
		clearTimeout(timer)
	}
}

async function sendEvent(
	type: ShopifyEventBody['type'],
	options: { shop: string; key: string | undefined; apiUrl?: string },
	payload: unknown,
): Promise<ShopifyEventResult> {
	try {
		const shop = normalizeShop(options.shop)
		if (!shop) {
			warn(`Skipped the ${type} event: "${String(options.shop)}" is not a <handle>.myshopify.com shop.`)
			return { ok: false, error: 'bad_shop' }
		}
		return await send({ type, shop, ...pickPayload(payload) }, options.key, options.apiUrl)
	} catch (err) {
		warn(`Could not send the ${type} event: ${String(err)}`)
		return { ok: false, error: 'network' }
	}
}

/** Tell Usero a merchant uninstalled your app. Resolves within 1.5 s and never throws, so your webhook still answers 200. */
export function shopifyUninstalled(options: ShopifyUninstalledOptions): Promise<ShopifyEventResult> {
	return sendEvent('app_uninstalled', options, options?.payload)
}

/** Forward Shopify's shop/redact so Usero deletes that shop's replays, feedback and people. Never throws. */
export function shopifyRedact(options: ShopifyRedactOptions): Promise<ShopifyEventResult> {
	return sendEvent('shop_redact', options, undefined)
}
