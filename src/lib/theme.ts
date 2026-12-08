// The theme this browser asked for, kept in localStorage. index.html reads
// the same key before the first paint, so a change here changes it there.
export const THEME_KEY = 'vite-ui-theme'

export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]
export type Mode = 'light' | 'dark'

export const parseTheme = (stored: string | null): Theme =>
	themes.find((theme) => theme === stored) ?? 'system'

// theme.css draws dark mode only where a colour like this one parses, in
// an @supports with the same value; anywhere else the page stays light.
export const DARK_COLOUR_PROBE =
	'oklab(from red calc(pow(l, 1) / hypot(a, 1)) a b)'

export const resolveTheme = (
	theme: Theme,
	prefersDark: boolean,
	darkRenders = true
): Mode =>
	darkRenders && (theme === 'dark' || (theme === 'system' && prefersDark))
		? 'dark'
		: 'light'
