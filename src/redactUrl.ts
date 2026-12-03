// rrweb EventType.Meta: carries the page href and viewport size, emitted right before every FullSnapshot.
// A snapshot-only session needs it, otherwise the viewer has no page URL and no canvas size.
export const RRWEB_EVENT_TYPE_META = 4

// Shopify embedded apps load with a session JWT in ?id_token=; keep it out of recordings (the server strips startUrl).
export const redactUrl = (href: string): string => href.replace(/([?&])id_token=[^&#]*&?/, '$1').replace(/[?&](?=#|$)/, '')

export function redactMetaHref({ type, data }: { type: number; data: unknown }): void {
	if (type === RRWEB_EVENT_TYPE_META && data && typeof data === 'object' && 'href' in data && typeof data.href === 'string')
		data.href = redactUrl(data.href)
}
