import { getButtonColors, getGradientEnd } from './colorUtils'
import { WIDGET_CSS_VARIABLES, type WidgetTheme, type WidgetThemeColor } from './types'

// Strips characters that could close the declaration or the rule.
function cssValue(value: string): string {
	return value.replace(/[;{}<>]/g, '')
}

// `:host` rule with the resolved theme as --usero-* variables. A page rule on
// [data-usero-widget] beats :host, so customers override without !important.
// --usero-primary-end is derived from --usero-primary where relative colours
// are supported, so overriding the primary also moves the gradient. The test carries the maths:
// Safari 16.4 to 17 takes plain relative colours but not those, and would paint no gradient at all.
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
@supports (color: rgb(from red max(0, r - 60) g b)) {
:host {
--usero-primary-end: rgb(from var(--usero-primary) max(0, r - 60) min(255, g + 40) min(255, b + 20));
}
}
`
}
