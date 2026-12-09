// Seconds of audio per uploaded chunk. The server imports this to turn a chunk count into a duration, so the two can't drift.
// 5 s keeps at most ~5 s at risk on teardown and keeps the trailing chunk under the ~64 KB sendBeacon cap; don't go lower.
export const DEFAULT_CHUNK_SECONDS = 5
