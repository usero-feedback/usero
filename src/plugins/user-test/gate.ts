// What the plugin entry reads on every page view to decide whether a test is running. Keep it tiny: it ships to every
// page, while the recorder and its UI load only when this says a test is active.

import { isValidSdkSessionId } from '../../identity'
import type { ActiveSessionState } from './shared'

export const DEFAULT_QUERY_PARAM = 'usero_test'
// Per-origin resume state. A single active user-test session per origin: the
// participant can only be inside one test at a time, so we don't key by slug.
// localStorage (not sessionStorage) so the entry survives a hard cross-origin
// navigation away-and-back (e.g. an OAuth round-trip) within the same tab.
export const ACTIVE_SESSION_STORAGE_KEY = 'usero:user-test:active-session'
// A persisted active session older than this is treated as stale and ignored on
// init, so a long-abandoned entry can never silently start recording on an
// unrelated later visit. Matches the spirit of the server-side stale sweep.
export const ACTIVE_SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000 // 2h
// Max idle time between the page hiding (pauseFlow writes pausedAt) and the
// participant returning, for a paused session to still be RESUME-eligible. The
// 2h ACTIVE_SESSION_MAX_AGE_MS cap is anchored to startedAt (test start) and is
// never refreshed, so without this an unrelated return to the origin within 2h
// would re-adopt the test and silently re-acquire the mic. 30 min is a sane
// "they stepped away and came back" bound; longer idle => session is abandoned.
export const RESUME_MAX_IDLE_MS = 30 * 60 * 1000 // 30m

export function parseActiveSession(raw: unknown): ActiveSessionState | null {
	if (typeof raw !== 'object' || raw === null) return null
	const s = raw as {
		slug?: unknown
		sessionId?: unknown
		nextChunkIndex?: unknown
		startedAt?: unknown
		status?: unknown
		sdkSessionId?: unknown
		pausedAt?: unknown
		audioStartedAt?: unknown
		replayStartedAt?: unknown
		taskIndex?: unknown
	}
	if (typeof s.slug !== 'string' || !s.slug) return null
	if (typeof s.sessionId !== 'string' || !s.sessionId) return null
	if (typeof s.nextChunkIndex !== 'number' || !Number.isInteger(s.nextChunkIndex) || s.nextChunkIndex < 0) return null
	if (typeof s.startedAt !== 'number' || !Number.isFinite(s.startedAt)) return null
	const status = s.status === 'paused' ? 'paused' : 'active'
	const result: ActiveSessionState = {
		slug: s.slug,
		sessionId: s.sessionId,
		nextChunkIndex: s.nextChunkIndex,
		startedAt: s.startedAt,
		status,
	}
	// Loose sanity filter, same shape the core uses for the id. A bad value is
	// dropped (resume still works for audio, only the replay link is at risk).
	if (typeof s.sdkSessionId === 'string' && isValidSdkSessionId(s.sdkSessionId)) {
		result.sdkSessionId = s.sdkSessionId
	}
	if (typeof s.pausedAt === 'number' && Number.isFinite(s.pausedAt)) {
		result.pausedAt = s.pausedAt
	}
	if (typeof s.audioStartedAt === 'number' && Number.isFinite(s.audioStartedAt)) {
		result.audioStartedAt = s.audioStartedAt
	}
	if (typeof s.replayStartedAt === 'number' && Number.isFinite(s.replayStartedAt)) {
		result.replayStartedAt = s.replayStartedAt
	}
	if (typeof s.taskIndex === 'number' && Number.isInteger(s.taskIndex) && s.taskIndex > 0) result.taskIndex = s.taskIndex
	return result
}

// Read the persisted active session for this origin, or null when absent,
// unparseable, or stale (> ACTIVE_SESSION_MAX_AGE_MS). Storage access is wrapped
// because localStorage can throw in sandboxed iframes / lockdown modes; a throw
// must never break the plugin (we just don't resume).
export function readActiveSession(): ActiveSessionState | null {
	try {
		const raw = window.localStorage?.getItem(ACTIVE_SESSION_STORAGE_KEY)
		if (!raw) return null
		const parsed = parseActiveSession(JSON.parse(raw))
		if (!parsed) return null
		if (Date.now() - parsed.startedAt > ACTIVE_SESSION_MAX_AGE_MS) {
			clearActiveSession()
			return null
		}
		// Idle gate: a paused session (the page hid mid-test) is only resumable
		// for RESUME_MAX_IDLE_MS after the pause. Beyond that, treat the test as
		// abandoned so an unrelated return to this origin (within the 2h
		// startedAt cap, which never refreshes) can't silently re-adopt it and
		// re-acquire the mic. startedAt stays the duration anchor; pausedAt is the
		// idle clock.
		if (parsed.status === 'paused' && typeof parsed.pausedAt === 'number') {
			if (Date.now() - parsed.pausedAt > RESUME_MAX_IDLE_MS) {
				clearActiveSession()
				return null
			}
		}
		return parsed
	} catch {
		return null
	}
}

export function clearActiveSession(): void {
	try {
		window.localStorage?.removeItem(ACTIVE_SESSION_STORAGE_KEY)
	} catch {
		// ignore
	}
}

export function getTestSlug(queryParam: string): string | null {
	if (typeof window === 'undefined' || typeof window.location === 'undefined') return null
	try {
		const params = new URLSearchParams(window.location.search)
		const slug = params.get(queryParam)
		if (!slug) return null
		const cleaned = slug.trim().slice(0, 64)
		if (!/^[a-z0-9-]+$/i.test(cleaned)) return null
		return cleaned
	} catch {
		return null
	}
}
