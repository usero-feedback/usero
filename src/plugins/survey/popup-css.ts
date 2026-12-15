// The popup's stylesheet, from the approved prototype. Minified at build, so keep it a plain template literal.
// The dashboard's Popup dialog draws its preview with it too (app/components/forms/PopupPreview.tsx).
export const POPUP_CSS = `
.fb-btn { visibility: hidden }
.sv, .sv * { box-sizing: border-box }
.sv {
	position: fixed; z-index: 2147483647; margin: 0 auto; max-width: 420px;
	left: calc(12px + env(safe-area-inset-left)); right: calc(12px + env(safe-area-inset-right));
	bottom: calc(12px + env(safe-area-inset-bottom) + var(--sv-up));
	display: flex; border-radius: 18px;
	background: var(--usero-background); color: var(--usero-text); border: 1px solid var(--usero-border);
	box-shadow: 0 2px 6px rgb(0 0 0 / .12), 0 16px 48px rgb(0 0 0 / .28);
	font: 500 15px/1.25 var(--usero-font, system-ui);
	animation: sv .28s cubic-bezier(.2, .8, .2, 1);
}
@keyframes sv { from { opacity: 0; transform: translateY(16px) } }
.sv .b { flex: 1; min-width: 0; overflow: auto; overscroll-behavior: contain; padding: 0 16px }
.sv p { margin: 0 40px 0 0; padding: 18px 0; font-size: 17px; font-weight: 600; outline: 0; text-wrap: balance }
.sv .g { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.3em), 1fr)); gap: 8px; margin: -4px 0 16px }
.sv form { display: flex; flex-wrap: wrap; gap: 8px; grid-column: 1 / -1 }
.sv button, .sv input { font: inherit; color: inherit; border: 0; border-radius: 12px; min-height: 48px; padding: 0 12px }
.sv button { background: color-mix(in srgb, var(--usero-text) 9%, transparent); cursor: pointer; text-align: left; touch-action: manipulation }
.sv .g > :enabled:hover { background: color-mix(in srgb, var(--usero-text) 15%, transparent) }
.sv :not(p):focus-visible { outline: 2px solid var(--usero-primary); outline-offset: 2px }
.sv .x { position: absolute; top: 3px; right: 5px; width: 48px; padding: 0; background: none; opacity: .75; text-align: center; font: 300 28px/1 system-ui }
.sv :disabled { grid-column: 1 / -1; box-shadow: inset 0 0 0 1.5px var(--usero-primary); cursor: auto }
.sv :disabled:after { content: "✓"; float: right; font-weight: 700; color: var(--usero-primary) }
.sv input { flex: 1 1 7em; min-width: 0; font-size: max(16px, 1em); background: none; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--usero-text) 60%, transparent) }
.sv input:focus-visible { outline-offset: -2px }
.sv ::placeholder { color: inherit; opacity: .65 }
.sv form button { background: var(--usero-button-background); color: var(--usero-button-text); font-weight: 600; padding: 0 18px }
.sv:not(.a) form, .sv.a .g > :enabled, .sv.s.a p, .sv.s.a :disabled { display: none }
.sv.s.a .g { margin: 8px 40px 8px 0 }
.sv.a * { animation: sh .25s }
@keyframes sh { 0%, 99% { pointer-events: none } }
@media (min-width: 600px) { .sv { left: auto; right: 24px; bottom: calc(24px + var(--sv-up)); width: 380px } }
@media (prefers-reduced-motion: reduce) { .sv { animation: none } }
`
