// CSS used by both entry points.
//
// React entry injects it once into <head> via injectFeedbackCSS().
// Vanilla entry injects it inside a shadow root, so host page styles
// can't bleed in and our class names can't collide with the host.

import { getButtonColors, getGradientEnd } from './colorUtils'
import {
	EMOJI_BACKGROUNDS,
	WIDGET_CSS_VARIABLES,
	type WidgetTheme,
	type WidgetThemeColor,
} from './types'

const RATING_BACKGROUNDS_CSS = ([1, 2, 3, 4] as const)
	.map(r => `.fb-ec--r${r}{background:${EMOJI_BACKGROUNDS[r]}}`)
	.join('')

// Kept free of ${} so the build can minify it (tsup.config.ts).
export const FEEDBACK_CSS = `
@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.fb-es {
  display: flex;
  justify-content: center;
  gap: 12px;
  padding-bottom: 8px;
}

.fb-ec {
  border-radius: 16px;
  padding: 0 5px;
  transition: all 300ms cubic-bezier(0.68, -0.55, 0.265, 1.55);
  border: 3px solid transparent;
  cursor: pointer;
  text-align: center;
}

.fb-ec--sel {
  border-color: var(--usero-primary, #2563eb);
  transform: scale(1.05);
  box-shadow: 0 4px 15px rgba(37, 99, 235, 0.2);
  box-shadow: 0 4px 15px color-mix(in srgb, var(--usero-primary, #2563eb) 20%, transparent);
}

.fb-eb {
  background: transparent;
  border: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  width: 100%;
  padding: 0;
  transition: all 200ms ease;
}

.fb-eb:focus-visible {
  outline: 2px solid var(--usero-primary, #2563eb);
  outline-offset: 2px;
  border-radius: 12px;
}

.fb-ei {
  font-size: 36px;
  transition: transform 200ms ease;
}

.fb-el {
  font-size: 13px;
  font-weight: 600;
  color: currentColor;
  line-height: 1.2;
}

.fb-hdr {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 0 4px;
  margin: 0 var(--fb-g);
}

.fb-msg {
  font-size: 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  margin-bottom: 8px;
  border-radius: 6px;
}

.fb-msg--err {
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  color: #dc2626;
}

.fb-sub {
  width: 100%;
  padding: 12px 24px;
  border: none;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 200ms ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.fb-sub--dis {
  cursor: not-allowed;
  opacity: 0.5;
}

.fb-spin {
  width: 16px;
  height: 16px;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

/* Header and Send stay put; only the fields between them scroll. */
.fb-cnt { --fb-g: 24px; }
.fb-cnt, .fb-form { display: flex; flex-direction: column; min-height: 0; }
.fb-body { overflow-x: hidden; overflow-y: auto; min-height: 0; padding: 10px var(--fb-g) 0; }
.fb-foot { margin: 0 var(--fb-g); padding: 12px 0 16px; border-top: 1px solid var(--usero-border); }

/* Sent state: the check draws in using the Send button's colours. */
.fb-sent { display: grid; justify-items: center; align-content: center; gap: 14px; padding: 28px var(--fb-g) 36px; box-sizing: border-box; outline: none; }
.fb-chk { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--usero-button-background); color: var(--usero-button-text); }
.fb-chk svg { width: 30px; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; animation: fb-draw 350ms 100ms ease-out backwards; }
@keyframes fb-draw { from { stroke-dashoffset: 1; } }
.fb-sent-t { margin: 0; font-size: 18px; font-weight: 600; color: var(--usero-text); }
@media (prefers-reduced-motion: reduce) {
  .fb-chk svg { animation: none; }
  .fb-pnl-base { transition: none; }
}

.fb-ttl { margin: 0; font-size: 20px; font-weight: 600; }

.fb-ta {
  width: 100%;
  min-height: 80px;
  padding: 10px;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
  resize: vertical;
  transition: border-color 150ms ease;
  margin-bottom: 2px;
  box-sizing: border-box;
}

.fb-toolrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.fb-charcount {
  font-size: 12px;
  margin-left: auto;
  text-align: right;
}

.fb-charcount--low {
  color: #dc2626;
}

.fb-email {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}

.fb-email-lbl {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.fb-email-cb {
  margin: 0;
  cursor: pointer;
}

.fb-email-inp {
  width: 100%;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 14px;
  outline: none;
  transition: border-color 150ms ease;
  box-sizing: border-box;
}

.fb-btn {
  position: fixed;
  width: 50px;
  height: 50px;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  transition: all 300ms cubic-bezier(0.68, -0.55, 0.265, 1.55);
  z-index: 9998;
  color: #ffffff;
  top: 50%;
  transform: translateY(-50%);
  box-shadow: 0 4px 15px rgba(37, 99, 235, 0.3);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  box-sizing: border-box;
}

.fb-btn--right {
  right: -25px;
  border-radius: 40px 0 0 40px;
  padding-right: 8px;
  box-shadow: -4px 0 15px rgba(37, 99, 235, 0.3);
}

.fb-btn--left {
  left: -25px;
  border-radius: 0 40px 40px 0;
  padding-left: 8px;
  box-shadow: 4px 0 15px rgba(37, 99, 235, 0.3);
}

.fb-btn--right.fb-btn--open {
  right: -15px;
  transform: translateY(-50%) scale(1.05);
}

.fb-btn--left.fb-btn--open {
  left: -15px;
  transform: translateY(-50%) scale(1.05);
}

/* Labelled corner pill. Rules sit after the tab ones so the shared
   .fb-btn--right/left offsets and open transform are overridden. */
.fb-btn--pill {
  width: auto;
  height: auto;
  top: auto;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  transform: none;
  gap: 8px;
  padding: 12px 18px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
  max-width: calc(100vw - 40px);
  box-shadow: 0 4px 15px rgba(37, 99, 235, 0.3);
}

.fb-btn--pill.fb-btn--right {
  right: 20px;
  left: auto;
}

.fb-btn--pill.fb-btn--left {
  left: 20px;
  right: auto;
}

.fb-btn--pill.fb-btn--open {
  transform: scale(1.05);
}

.fb-btn-lbl {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fb-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.3);
  transition: opacity 300ms ease;
  z-index: 9999;
  backdrop-filter: blur(8px);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  box-sizing: border-box;
}

.fb-pnl-base {
  position: fixed;
  top: 10vh;
  width: 400px;
  max-width: 90vw;
  max-height: 80vh;
  box-shadow: var(--usero-shadow, 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05));
  background-color: var(--usero-background);
  transition: transform 300ms cubic-bezier(0.25, 0.46, 0.45, 0.94);
  z-index: 10000;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  box-sizing: border-box;
}

.fb-pnl--right { right: 0; }
.fb-pnl--right.fb-pnl--open { transform: translateX(0px); }
.fb-pnl--right.fb-pnl--closed { transform: translateX(100%); }

.fb-pnl--left { left: 0; }
.fb-pnl--left.fb-pnl--open { transform: translateX(0px); }
.fb-pnl--left.fb-pnl--closed { transform: translateX(-100%); }

.fb-close-btn {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  opacity: 0.7;
  padding: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: background-color 150ms ease;
}

.fb-up {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 8px;
}

.fb-upb {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 8px 12px;
  border-radius: 8px;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 150ms ease, opacity 150ms ease;
  font-family: inherit;
}

.fb-upb:hover:not(.fb-upb--dis) {
  background-color: rgba(37, 99, 235, 0.06);
}

.fb-upb--dis {
  cursor: not-allowed;
  opacity: 0.5;
}

.fb-ups {
  width: 12px;
  height: 12px;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  display: inline-block;
}

.fb-up-extras {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fb-upe {
  font-size: 12px;
  color: #dc2626;
}

.fb-ss {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.fb-sp {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid rgba(0, 0, 0, 0.08);
}

.fb-si {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.fb-sr {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.fb-sr:hover {
  background: rgba(0, 0, 0, 0.85);
}

.fb-sl {
  font-size: 11px;
  opacity: 0.6;
}

.fb-btn,
.fb-sub {
  background: var(--usero-button-background);
  color: var(--usero-button-text);
}
.fb-pnl--right { border-left: 1px solid var(--usero-border); }
.fb-pnl--left { border-right: 1px solid var(--usero-border); }
.fb-hdr { border-bottom: 1px solid var(--usero-border); }
.fb-ttl,
.fb-close-btn,
.fb-eb,
.fb-el,
.fb-email-lbl {
  color: var(--usero-text);
}
.fb-ta,
.fb-email-inp {
  border: 1px solid var(--usero-border);
  color: var(--usero-text);
  background-color: var(--usero-background);
}
.fb-upb {
  border: 1px solid var(--usero-border);
  color: var(--usero-text);
}
.fb-charcount { color: var(--usero-text); opacity: 0.6; }
.fb-charcount--low { color: #dc2626; opacity: 1; }
.fb-sub--dis { opacity: 0.6; }

@media (max-width: 768px) {
  .fb-pnl-base {
    width: 100% !important;
    max-width: none !important;
    top: 4vh !important;
    max-height: 92vh !important;
  }
  .fb-cnt { --fb-g: 18px; }
  .fb-ta { font-size: 16px !important; min-height: 64px !important; }
  .fb-ttl { font-size: 18px !important; }
  .fb-ei { font-size: 24px !important; }
  .fb-el { font-size: 11px !important; }
  .fb-sub { padding: 12px 20px !important; font-size: 16px !important; }
}
` + RATING_BACKGROUNDS_CSS

// Strips characters that could close the declaration or the rule.
function cssValue(value: string): string {
	return value.replace(/[;{}<>]/g, '')
}

// `:host` rule with the resolved theme as --usero-* variables. A page rule on
// [data-usero-widget] beats :host, so customers override without !important.
// --usero-primary-end is derived from --usero-primary where relative colours
// are supported, so overriding the primary also moves the gradient.
export function buildThemeVariablesCss(theme: WidgetTheme): string {
	const decls = (Object.keys(WIDGET_CSS_VARIABLES) as Array<WidgetThemeColor>)
		.map(key => `  ${WIDGET_CSS_VARIABLES[key]}: ${cssValue(theme[key])};`)
		.join('\n')
	const button = getButtonColors(theme.primary, theme.buttonStyle)
	return `:host {
${decls}
  --usero-primary-end: ${cssValue(getGradientEnd(theme.primary))};
  --usero-button-background: ${button.background};
  --usero-button-text: ${button.color};
}
@supports (color: rgb(from red r g b)) {
  :host {
    --usero-primary-end: rgb(from var(--usero-primary) max(0, r - 60) min(255, g + 40) min(255, b + 20));
  }
}
`
}

export function injectFeedbackCSS(): void {
	if (typeof document === 'undefined') return
	const styleId = 'usero-feedback-widget-css'
	if (document.getElementById(styleId)) return
	const style = document.createElement('style')
	style.id = styleId
	style.textContent = FEEDBACK_CSS
	document.head.appendChild(style)
}
