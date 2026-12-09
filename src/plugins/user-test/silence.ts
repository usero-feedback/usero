// Pure silence helpers, public exports of the plugin entry. Kept apart from recorder.ts so the entry stays small.

// Threshold rationale (dBFS, full-scale = 0):
//   - True failure is essentially digital silence: every sample ~0, so RMS is
//     -Infinity (or, with analyser float error, well below -80 dB).
//   - Confirmed-real speech in our captured data sits around -36 dB RMS.
//   - Quiet-but-present speech (a soft talker) sits around -40 to -50 dB.
// We set the bar at -80 dB: only treat the stream as silent when RMS is
// effectively zero. Phone noise suppression pulls the pauses between sentences
// to -60 to -75 dB, which tripped the old -60 line mid-test (Pip, 2026-12-08).
// This is deliberately conservative per the product decision: warn, never
// block, and never false-positive on a real voice.
export const SILENCE_RMS_DB_THRESHOLD = -80

// dBFS for a fully-silent (all-zero) window is -Infinity. Floor it to a finite
// value so the pure decision function stays total and testable.
export const SILENCE_FLOOR_DB = -100

// Compute RMS in dBFS from normalized float time-domain samples (each in
// [-1, 1], as produced by AnalyserNode.getFloatTimeDomainData). Returns a
// finite dB value floored at SILENCE_FLOOR_DB so an all-zero window doesn't
// yield -Infinity. Pure, no Web Audio needed: unit-tested directly.
export function rmsDbFromSamples(samples: Float32Array | number[]): number {
	const n = samples.length
	if (n === 0) return SILENCE_FLOOR_DB
	let sumSquares = 0
	for (let i = 0; i < n; i += 1) {
		const s = samples[i] ?? 0
		sumSquares += s * s
	}
	const rms = Math.sqrt(sumSquares / n)
	if (rms <= 0) return SILENCE_FLOOR_DB
	const db = 20 * Math.log10(rms)
	return db < SILENCE_FLOOR_DB ? SILENCE_FLOOR_DB : db
}

// Pure silence decision. Accepts EITHER an already-computed RMS dB value (a
// number) OR a sample window (array). True only when the level is at/below the
// conservative silence threshold. A real voice, even a quiet one (-40 to
// -50 dB), is comfortably above the line and returns false.
export function isStreamSilent(input: number | Float32Array | number[]): boolean {
	const rmsDb = typeof input === 'number' ? input : rmsDbFromSamples(input)
	return rmsDb <= SILENCE_RMS_DB_THRESHOLD
}
