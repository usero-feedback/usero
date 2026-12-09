// Stylesheet for the finished screens (complete, ended early, session ended). Plain literal so the build minifies it.
export const THANKS_CSS = `
	/* Warm-stone palette as variables, dark when the OS is. Scrollable so the primary action stays reachable on a
	   short phone with the keyboard open. */
	.thanks {
		--bg: #fff; --ink: #1c1917; --t2: #292524; --t3: #44403c; --t4: #57534e; --t5: #78716c; --t6: #a8a29e;
		--line: #f0eeec; --edge: #e7e5e4; --soft: #fafaf9; --hov: #d6d3d1; --err: #b91c1c;
		--ok-bg: #ecfdf5; --ok: #059669; --ok-chip: #d1fae5; --warm-bg: #fff7ed; --warm-edge: #fed7aa; --warm-ink: #9a3412;
		color-scheme: light;
		position: fixed; inset: 0;
		display: flex; align-items: flex-start; justify-content: center;
		background: rgba(28, 25, 23, 0.62);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		color: var(--ink);
		font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
		z-index: 2147483647;
		padding: 24px 14px calc(env(safe-area-inset-bottom, 0px) + 24px);
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
	}
	@media (prefers-color-scheme: dark) {
		.thanks {
			--bg: #1c1917; --ink: #fafaf9; --t2: #e7e5e4; --t3: #d6d3d1; --t4: #a8a29e; --t5: #a8a29e; --t6: #8a827c;
			--line: #2e2a27; --edge: #3d3834; --soft: #262220; --hov: #5c5550; --err: #fca5a5;
			--ok-bg: rgba(16, 185, 129, 0.14); --ok: #34d399; --ok-chip: rgba(16, 185, 129, 0.2);
			--warm-bg: rgba(234, 88, 12, 0.13); --warm-edge: rgba(234, 88, 12, 0.36); --warm-ink: #fdba74;
			color-scheme: dark;
			background: rgba(0, 0, 0, 0.62);
		}
		.thanks .thanks-card { box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.07); }
	}
	.thanks-card {
		background: var(--bg); color: var(--ink);
		border-radius: 22px; padding: 30px 22px 24px;
		max-width: 400px; width: 100%;
		margin: auto 0;
		box-shadow: 0 24px 60px rgba(28, 25, 23, 0.28), 0 2px 8px rgba(28, 25, 23, 0.12);
		text-align: left;
		animation: thanks-in 0.34s cubic-bezier(0.16, 1, 0.3, 1);
	}
	@keyframes thanks-in {
		from { opacity: 0; transform: translateY(14px) scale(0.985); }
		to   { opacity: 1; transform: translateY(0) scale(1); }
	}
	.thanks-card .head { text-align: center; }
	.thanks h2 {
		margin: 0 0 7px; font-size: 22px; line-height: 1.2;
		font-weight: 600; letter-spacing: -0.018em; color: var(--ink);
	}
	.thanks .lede {
		margin: 0 auto 22px; font-size: 14.5px; line-height: 1.5;
		color: var(--t4); text-align: center; max-width: 30ch;
	}

	/* Status medallion: green tick when complete, warm ring when ended early */
	.thanks .check {
		width: 56px; height: 56px; border-radius: 50%;
		display: grid; place-items: center;
		margin: 0 auto 16px;
	}
	.thanks .check.ok {
		background: var(--ok-bg);
		box-shadow: inset 0 0 0 1px rgba(16,185,129,0.22);
		color: var(--ok);
	}
	.thanks .check.ok svg { width: 26px; height: 26px; }
	.thanks .check.early {
		background: var(--warm-bg);
		box-shadow: inset 0 0 0 1px rgba(234,88,12,0.20);
		color: #ea580c;
	}
	.thanks .check.early svg { width: 24px; height: 24px; }
	.thanks .check.ended {
		background: var(--soft);
		box-shadow: inset 0 0 0 1px rgba(120,113,108,0.20);
		color: var(--t5);
	}
	.thanks .check.ended svg { width: 24px; height: 24px; }

	/* Verified-checks list (complete) / progress list (ended early) */
	.thanks .checks {
		list-style: none; margin: 0 0 4px; padding: 0;
		border: 1px solid var(--line); border-radius: 14px;
		background: var(--soft); overflow: hidden;
	}
	.thanks .checks li {
		display: flex; align-items: center; gap: 11px;
		padding: 12px 14px; font-size: 14px; color: var(--t2);
		border-top: 1px solid var(--line);
	}
	.thanks .checks li:first-child { border-top: 0; }
	.thanks .checks .ic {
		width: 20px; height: 20px; border-radius: 50%;
		display: grid; place-items: center; flex-shrink: 0;
	}
	.thanks .checks .ic.done { background: var(--ok-chip); color: var(--ok); }
	.thanks .checks .ic.todo { background: var(--soft); color: var(--t6); box-shadow: inset 0 0 0 1px var(--edge); }
	.thanks .checks .ic svg { width: 12px; height: 12px; }
	.thanks .checks .todo + span { color: var(--t5); }

	/* Payout block (complete) */
	.thanks .payout { margin-top: 20px; }
	.thanks .payout-q {
		font-size: 12px; font-weight: 600; letter-spacing: 0.04em;
		text-transform: uppercase; color: var(--t6);
		margin: 0 0 10px;
	}
	.thanks .pay-primary {
		width: 100%; box-sizing: border-box;
		appearance: none; border: 0; cursor: pointer;
		background: #ea580c; color: #fff;
		padding: 15px 18px; border-radius: 14px;
		font: inherit; font-weight: 600; font-size: 15.5px;
		line-height: 1.3; text-align: center;
		box-shadow: 0 6px 16px rgba(234, 88, 12, 0.28);
		transition: background 0.15s ease, transform 0.07s ease, box-shadow 0.15s ease;
	}
	.thanks .pay-primary:hover { background: #c2410c; }
	.thanks .pay-primary:active { transform: scale(0.985); }
	.thanks .pay-primary:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; }
	.thanks .pay-primary[disabled] { opacity: 0.6; cursor: progress; box-shadow: none; }
	.thanks .pay-primary .amt { font-variant-numeric: tabular-nums; }
	.thanks .pay-alt {
		display: block; width: 100%;
		margin-top: 12px; padding: 4px;
		background: none; border: 0; cursor: pointer;
		font: inherit; font-size: 13px; font-weight: 500;
		color: var(--t5); text-align: center;
		text-decoration: underline; text-underline-offset: 2px;
		transition: color 0.15s ease;
	}
	.thanks .pay-alt:hover { color: var(--t3); }
	.thanks .pay-alt:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; border-radius: 6px; }
	.thanks [hidden] { display: none !important; }

	/* Alternate-email expander */
	.thanks .pay-edit { margin-top: 14px; animation: pop-in 0.2s cubic-bezier(0.2,0.8,0.2,1); }
	.thanks .pay-edit[hidden] { display: none; }
	.thanks .pay-label {
		display: block; margin: 0 0 7px;
		font-size: 13px; font-weight: 500; color: var(--t3);
	}
	.thanks .pay-input {
		width: 100%; box-sizing: border-box;
		padding: 12px 13px;
		background: var(--bg); border: 1px solid var(--edge); border-radius: 11px;
		font: inherit; font-size: 15px; color: var(--ink);
		transition: border-color 0.15s ease, box-shadow 0.15s ease;
	}
	.thanks .pay-input:focus {
		outline: none; border-color: #ea580c;
		box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.16);
	}
	.thanks .pay-input::placeholder { color: var(--t6); }
	.thanks .pay-eta {
		margin: 14px 0 0; font-size: 12px; line-height: 1.45;
		color: var(--t6); text-align: center;
	}

	/* Ended-early "what unlocks the reward" note */
	.thanks .early-note {
		display: flex; align-items: flex-start; gap: 10px;
		margin-top: 18px; padding: 13px 14px;
		background: var(--warm-bg); border: 1px solid var(--warm-edge); border-radius: 13px;
		font-size: 13.5px; line-height: 1.45; color: var(--warm-ink);
	}
	.thanks .early-note svg { width: 17px; height: 17px; flex-shrink: 0; margin-top: 1px; color: #ea580c; }
	.thanks .early-actions { margin-top: 18px; display: flex; flex-direction: column; gap: 10px; }
	.thanks .resume-btn {
		width: 100%; box-sizing: border-box;
		appearance: none; border: 0; cursor: pointer;
		background: #ea580c; color: #fff;
		padding: 15px 18px; border-radius: 14px;
		font: inherit; font-weight: 600; font-size: 15.5px;
		box-shadow: 0 6px 16px rgba(234, 88, 12, 0.28);
		transition: background 0.15s ease, transform 0.07s ease;
	}
	.thanks .resume-btn:hover { background: #c2410c; }
	.thanks .resume-btn:active { transform: scale(0.985); }
	.thanks .resume-btn:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; }
	.thanks .exit-btn {
		width: 100%; box-sizing: border-box;
		appearance: none; border: 0; background: none; cursor: pointer;
		padding: 4px; font: inherit; font-size: 13px; line-height: 1.45;
		color: var(--t5); text-align: center;
	}
	.thanks .exit-btn:hover { color: var(--t3); }
	.thanks .exit-btn:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; border-radius: 6px; }

	/* End-of-test note (shown after payout is set, complete path only) */
	.thanks .note-section {
		margin-top: 22px; padding-top: 20px;
		border-top: 1px solid var(--line);
	}
	.thanks .end-label {
		display: block; margin: 0 0 8px;
		font-size: 13px; font-weight: 500; color: var(--t3);
	}
	.thanks .end-textarea {
		width: 100%; box-sizing: border-box;
		min-height: 84px; resize: vertical;
		padding: 12px 13px;
		background: var(--soft);
		border: 1px solid var(--edge);
		border-radius: 12px;
		font: inherit; font-size: 14.5px; line-height: 1.5;
		color: var(--ink);
		transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
	}
	.thanks .end-textarea:focus {
		outline: none; border-color: #ea580c; background: var(--bg);
		box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.14);
	}
	.thanks .end-textarea::placeholder { color: var(--t6); }
	.thanks .end-actions {
		display: flex; gap: 10px; margin-top: 14px;
	}
	.thanks .end-actions button {
		flex: 1;
		appearance: none; border: 1px solid var(--edge);
		background: var(--bg); color: var(--t3);
		padding: 12px 14px; border-radius: 12px;
		font: inherit; font-weight: 600; font-size: 14px;
		cursor: pointer;
		transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
	}
	.thanks .end-actions button:hover { background: var(--soft); border-color: var(--hov); }
	.thanks .end-actions button.primary {
		background: var(--ink); color: var(--bg); border-color: var(--ink); flex: 1.4;
	}
	.thanks .end-actions button.primary:hover { background: var(--ink); opacity: 0.88; }
	.thanks .end-actions button[disabled] { opacity: 0.55; cursor: progress; }
	.thanks .end-actions button:focus-visible { outline: 2px solid #ea580c; outline-offset: 2px; }
	.thanks .end-hint {
		margin: 11px 0 0; font-size: 11.5px; color: var(--t6); text-align: center;
	}
	.thanks .end-sent {
		margin-top: 16px; text-align: center; color: var(--t4); font-size: 13.5px; line-height: 1.45;
	}
	.thanks .end-error { margin: 10px 0 0; font-size: 12.5px; color: var(--err); text-align: center; }
	@media (prefers-reduced-motion: reduce) {
		.thanks-card, .thanks .pay-edit { animation: none; }
	}
`
