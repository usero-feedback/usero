// Stylesheet for the recorder bar, its status and task card, toasts, the Finish confirm and the notes popover.
// A plain template literal (no interpolation, no backslashes) so the build can minify it.
export const BAR_CSS = `
	:host { all: initial; }
	.anchor {
		/* --keyboard-inset: height of the mobile soft keyboard (visualViewport watcher). --host-inset: lift that keeps
		   the bar above the site's own fixed bottom controls (placement watcher). Both 0px when not needed. */
		--keyboard-inset: 0px;
		--host-inset: 0px;
		position: fixed;
		bottom: calc(env(safe-area-inset-bottom, 0px) + 16px + var(--keyboard-inset) + var(--host-inset));
		left: 50%; transform: translateX(-50%);
		display: flex; flex-direction: column; align-items: center; gap: 8px;
		z-index: 2147483646; max-width: calc(100vw - 32px);
		font: 13px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
		color: #fff;
		transition: bottom 0.18s ease-out;
	}
	/* Panning the visual viewport must track 1:1 (animating reads as lag); the watcher flips this per source. */
	.anchor[data-vv-scrolling="true"] { transition: none; }
	/* Keyboard open: the keyboard covers the home-indicator zone and the site's bottom bar, so tuck in to an 8px gap. */
	.anchor[data-keyboard-open="true"] { bottom: calc(var(--keyboard-inset) + 8px); }
	.bar {
		display: inline-flex; align-items: center; gap: 6px;
		padding: 6px 8px 6px 6px;
		background: rgba(17,17,17,0.82);
		border: 1px solid rgba(255,255,255,0.08);
		border-radius: 999px;
		box-shadow: 0 8px 24px rgba(0,0,0,0.22);
		backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
		max-width: 100%; box-sizing: border-box;
	}

	/* Status and task card: one slot above the bar, big enough to read at a glance on a phone. */
	.card, .finish-confirm {
		box-sizing: border-box; width: min(360px, calc(100vw - 32px));
		background: rgba(17,17,17,0.94);
		border: 1px solid rgba(255,255,255,0.10);
		border-radius: 18px; padding: 16px;
		box-shadow: 0 16px 40px rgba(0,0,0,0.32);
		line-height: 1.4;
		animation: pop-in 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.card {
		display: grid; grid-template-columns: auto 1fr; column-gap: 14px; align-items: center;
		max-height: min(50vh, 360px); overflow-y: auto;
	}
	.card[hidden], .finish-confirm[hidden] { display: none; }
	.card[data-kind="task"] { grid-template-columns: 1fr; }
	.mark {
		grid-row: span 2; width: 44px; height: 44px; border-radius: 50%;
		display: grid; place-items: center; flex-shrink: 0;
	}
	.mark svg { width: 20px; height: 20px; }
	.card .k { font-size: 12.5px; font-weight: 500; color: rgba(255,255,255,0.6); font-variant-numeric: tabular-nums; margin: 0 0 4px; }
	.card .t { font-size: 16px; font-weight: 600; letter-spacing: -0.01em; margin: 0; }
	.card[data-kind="task"] .t { font-size: 15px; font-weight: 500; }
	.card .s { font-size: 13.5px; color: rgba(255,255,255,0.72); margin: 2px 0 0; }
	.acts { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
	.acts .btn { min-height: 40px; padding: 8px 16px; }

	/* Mic connecting: amber ring breathing out. Live: red dot with the record pulse. */
	.card[data-kind="connecting"] .mark { background: rgba(251,191,36,0.14); color: #fbbf24; animation: ring 1.6s ease-out infinite; }
	.card[data-kind="live"] .mark { background: rgba(239,68,68,0.16); }
	.card[data-kind="live"] .mark i { width: 14px; height: 14px; border-radius: 50%; background: #ef4444; animation: pulse 1.6s ease-out infinite; }
	.card[data-kind="saving"] .mark i {
		width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box;
		border: 2.5px solid rgba(255,255,255,0.18); border-top-color: #fff;
		animation: spin 0.9s linear infinite;
	}
	.card[data-kind="error"] .mark, .card[data-kind="nudge"] .mark { background: rgba(251,191,36,0.14); color: #fbbf24; font-size: 20px; font-weight: 700; }
	.card[data-kind="alldone"] .mark { background: rgba(16,185,129,0.16); color: #34d399; }
	@keyframes ring {
		0% { box-shadow: 0 0 0 0 rgba(251,191,36,0.45); }
		80%, 100% { box-shadow: 0 0 0 14px rgba(251,191,36,0); }
	}
	@keyframes spin { to { transform: rotate(360deg); } }

	/* Mic chip: pill-within-pill with dot + label, doubles as mute toggle. Shrinks with an ellipsis, never overflows. */
	.mic {
		display: inline-flex; align-items: center; gap: 7px;
		min-height: 32px; min-width: 0; flex-shrink: 1;
		padding: 0 11px 0 10px;
		border-radius: 999px;
		background: rgba(255,255,255,0.06);
		border: 1px solid rgba(255,255,255,0.06);
		color: #fff; font: inherit;
		cursor: pointer; appearance: none;
		transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
	}
	.mic:hover { background: rgba(255,255,255,0.12); }
	.mic:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
	.mic[data-mic-state="recording"] { background: rgba(239, 68, 68, 0.18); border-color: rgba(239, 68, 68, 0.5); }
	.mic[data-mic-state="recording"]:hover { background: rgba(239, 68, 68, 0.26); }
	.mic[data-mic-state="muted"] { background: rgba(251, 191, 36, 0.18); border-color: rgba(251, 191, 36, 0.45); color: #fcd34d; }
	.mic[data-mic-state="muted"]:hover { background: rgba(251, 191, 36, 0.26); }
	.mic[data-mic-state="connecting"] { background: rgba(251, 191, 36, 0.14); border-color: rgba(251, 191, 36, 0.32); color: #fcd34d; cursor: default; }
	.mic[data-mic-state="connecting"]:hover { background: rgba(251, 191, 36, 0.14); }
	.mic[data-mic-state="connecting"] .mic-icon { color: #fbbf24; animation: micBreathe 1.4s ease-in-out infinite; }
	/* Failed or can't-hear: tappable retry, amber so it reads as "look at me" without alarm. */
	.mic[data-mic-state="none"] { background: rgba(251,191,36,0.10); border-color: rgba(251,191,36,0.36); color: #fcd34d; cursor: pointer; }
	.mic[data-mic-state="none"]:hover { background: rgba(251,191,36,0.18); color: #fff; }
	@keyframes micBreathe {
		0%, 100% { opacity: 0.55; }
		50% { opacity: 1; }
	}
	.mic-icon { width: 13px; height: 13px; display: inline-block; flex-shrink: 0; }
	.mic-label { font-weight: 500; letter-spacing: 0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

	.dot {
		width: 7px; height: 7px; border-radius: 50%;
		background: #ef4444;
		box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.6);
		animation: pulse 1.6s ease-out infinite;
		flex-shrink: 0;
	}
	/* Connecting and mic problems carry their own icon and amber tint; the record dot would only crowd the label. */
	.mic[data-mic-state="connecting"] .dot, .mic[data-mic-state="none"] .dot { display: none; }
	.dot[data-state="no-audio"], .dot[data-state="finishing"] { background: #fbbf24; animation: none; }
	.dot[data-state="done"] { background: #10b981; animation: none; }
	.dot[data-state="error"] { background: #ef4444; animation: none; }

	.btn {
		appearance: none; border: 0; background: rgba(255,255,255,0.10);
		color: #fff; font: inherit; font-weight: 600;
		padding: 6px 12px; min-height: 32px; border-radius: 999px; cursor: pointer;
		transition: background 0.15s ease, transform 0.06s ease;
		display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
	}
	.btn:hover { background: rgba(255,255,255,0.20); }
	.btn:active { transform: scale(0.97); }
	.btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
	.btn[disabled] { opacity: 0.5; cursor: progress; }
	.tasks-btn { font-variant-numeric: tabular-nums; }
	.tasks-btn[aria-expanded="true"], .finish-btn[aria-expanded="true"] { background: rgba(255,255,255,0.24); }

	/* "Finish the test?" confirm: a card, so it can't be mistaken for the finished state. */
	.finish-confirm { display: flex; flex-wrap: wrap; gap: 10px; }
	.finish-confirm .q { flex: 1 0 100%; font-size: 16px; font-weight: 600; }
	.finish-confirm .q span { display: block; margin-top: 2px; font-size: 13.5px; font-weight: 400; color: rgba(255,255,255,0.72); }
	.finish-confirm .btn { flex: 1; min-height: 44px; font-size: 14px; }
	.btn-end { background: #dc2626; }
	.btn-end:hover { background: #b91c1c; }

	/* Start dialog: over a dimmed page until the mic is live. Orb and copy stay centred; the button row is reserved
	   from the start so "Start" appears without the layout jumping. */
	.scrim {
		position: fixed; inset: 0; z-index: 2147483647;
		display: grid; place-items: center; padding: 24px;
		background: rgba(28,25,23,0.6);
		touch-action: none; overscroll-behavior: contain;
		font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; color: #fff;
		animation: fade 0.2s ease-out;
	}
	.scrim[hidden] { display: none; }
	.start {
		box-sizing: border-box; width: min(360px, 100%);
		min-height: min(420px, 52vh); max-height: calc(100vh - 48px); overflow-y: auto;
		display: flex; flex-direction: column; align-items: center; gap: 22px;
		padding: 32px 24px 24px; border-radius: 26px; text-align: center;
		background: #1c1917; border: 1px solid rgba(255,255,255,0.08);
		box-shadow: 0 28px 70px rgba(0,0,0,0.45);
		animation: pop-in 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.start:focus { outline: none; }
	.orb {
		width: 104px; height: 104px; border-radius: 50%; flex-shrink: 0; margin-top: auto;
		display: grid; place-items: center;
		background: rgba(251,191,36,0.14); color: #fbbf24; font-size: 40px; font-weight: 700;
		transition: background 0.4s ease;
	}
	.orb svg { width: 44px; height: 44px; }
	.start[data-kind="connecting"] .orb, .start[data-kind="slow"] .orb { animation: orb 2s ease-out infinite; }
	.start[data-kind="live"] .orb { background: rgba(239,68,68,0.16); }
	.orb i { width: 30px; height: 30px; border-radius: 50%; background: #ef4444; animation: pulse 1.6s ease-out infinite; }
	.start h2 { margin: 0; font-size: 23px; line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; }
	.start p { margin: 8px auto 0; max-width: 28ch; font-size: 15.5px; color: rgba(255,255,255,0.72); }
	.start .acts { width: 100%; min-height: 48px; margin-top: auto; flex-wrap: wrap; gap: 10px; }
	.start .acts .btn { flex: 1 1 auto; min-height: 48px; font-size: 15px; }
	.start .note { margin: auto; font-size: 13.5px; color: rgba(255,255,255,0.5); }
	@keyframes orb {
		0% { box-shadow: 0 0 0 0 rgba(251,191,36,0.4); }
		80%, 100% { box-shadow: 0 0 0 26px rgba(251,191,36,0); }
	}
	@keyframes fade { from { opacity: 0; } }

	/* Note button: icon-only, matches mic chip footprint */
	.note-btn {
		width: 32px; min-height: 32px; padding: 0; flex-shrink: 0;
		background: rgba(255,255,255,0.06);
		border: 1px solid rgba(255,255,255,0.06);
		border-radius: 999px;
		display: inline-flex; align-items: center; justify-content: center; gap: 4px;
		color: #fff; font: inherit; cursor: pointer; appearance: none;
		transition: background 0.15s ease, border-color 0.15s ease, width 0.18s ease;
		overflow: hidden;
	}
	.note-btn:hover { background: rgba(255,255,255,0.14); }
	.note-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
	.note-btn[data-has-notes="true"] { width: auto; padding: 0 10px 0 9px; gap: 6px; }
	.note-btn[aria-expanded="true"] { background: rgba(255,255,255,0.22); border-color: rgba(255,255,255,0.18); }
	.note-icon { width: 14px; height: 14px; display: inline-block; }
	.note-count { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }

	.spacer { width: 1px; height: 18px; background: rgba(255,255,255,0.14); margin: 0 1px; flex-shrink: 0; }

	@media (max-width: 480px) {
		.bar { gap: 4px; padding: 5px 6px 5px 5px; }
		.bar .btn { padding: 7px 12px; min-height: 38px; }
		.mic, .note-btn { min-height: 38px; }
		.mic { padding: 0 10px 0 9px; gap: 6px; }
		.note-btn { width: 38px; }
		.note-btn[data-has-notes="true"] { width: auto; }
	}

	/* Hint toast: sits above the pill, auto-dismisses */
	.toast {
		background: rgba(17,17,17,0.92);
		border: 1px solid rgba(251, 191, 36, 0.45);
		color: #fff;
		padding: 9px 14px; border-radius: 12px;
		max-width: min(340px, calc(100vw - 32px));
		box-shadow: 0 12px 28px rgba(0,0,0,0.28);
		text-align: center; line-height: 1.4;
		animation: toast-in 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.toast[data-leaving="true"] { animation: toast-out 0.24s ease forwards; }
	.toast strong { color: #fcd34d; font-weight: 600; }
	@keyframes toast-in {
		from { opacity: 0; transform: translateY(6px); }
		to   { opacity: 1; transform: translateY(0); }
	}
	@keyframes toast-out {
		to { opacity: 0; transform: translateY(4px); }
	}

	/* "Recording resumed" / "Still recording": red record accent, reassurance rather than warning. */
	.resume-toast {
		display: inline-flex; align-items: center; gap: 8px;
		background: rgba(17,17,17,0.92);
		border: 1px solid rgba(239, 68, 68, 0.42);
		color: #fff; font-weight: 500; letter-spacing: 0.01em;
		padding: 8px 13px; border-radius: 999px;
		box-shadow: 0 12px 28px rgba(0,0,0,0.28);
		white-space: nowrap;
		animation: toast-in 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.resume-toast[data-leaving="true"] { animation: toast-out 0.24s ease forwards; }

	/* Notes popover */
	.note-popover {
		background: rgba(17,17,17,0.94);
		border: 1px solid rgba(255,255,255,0.10);
		border-radius: 14px; padding: 12px;
		width: min(340px, calc(100vw - 32px));
		box-shadow: 0 18px 40px rgba(0,0,0,0.36);
		display: flex; flex-direction: column; gap: 10px;
		animation: pop-in 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.note-popover[hidden] { display: none; }
	@keyframes pop-in {
		from { opacity: 0; transform: translateY(6px) scale(0.98); }
		to   { opacity: 1; transform: translateY(0) scale(1); }
	}
	.note-head { color: rgba(255,255,255,0.7); font-size: 12px; font-weight: 500; letter-spacing: 0.02em; }
	.note-textarea {
		width: 100%; box-sizing: border-box;
		min-height: 80px; resize: vertical;
		padding: 10px 11px;
		background: rgba(0,0,0,0.35);
		border: 1px solid rgba(255,255,255,0.10);
		border-radius: 10px;
		color: #fff; font: inherit; font-size: 13.5px;
		line-height: 1.45;
		transition: border-color 0.15s ease;
	}
	.note-textarea:focus { outline: none; border-color: rgba(255,255,255,0.32); }
	.note-textarea::placeholder { color: rgba(255,255,255,0.42); }
	.note-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.note-actions .hint { color: rgba(255,255,255,0.45); font-size: 11px; }
	.note-actions .group { display: inline-flex; gap: 6px; }
	.note-actions .btn { padding: 6px 12px; font-size: 12.5px; min-height: 32px; }
	.btn-primary { background: #fff !important; color: #111; }
	@media (hover: hover) { .btn-primary:hover { background: rgba(255,255,255,0.85) !important; } }
	.btn-ghost { background: transparent; color: rgba(255,255,255,0.7); }
	.btn-ghost:hover { background: rgba(255,255,255,0.10); color: #fff; }

	@keyframes pulse {
		0% { box-shadow: 0 0 0 0 rgba(239,68,68,0.55); }
		70% { box-shadow: 0 0 0 10px rgba(239,68,68,0); }
		100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
	}
	@media (prefers-reduced-motion: reduce) {
		.dot, .mark, .mark i, .mic-icon, .orb, .orb i { animation: none !important; }
		.card, .toast, .note-popover, .resume-toast, .finish-confirm, .scrim, .start { animation: none; }
		.orb { transition: none; }
		.resume-toast[data-leaving="true"] { opacity: 0; }
		.anchor { transition: none; }
	}
`
