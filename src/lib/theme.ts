// The theme this browser asked for, kept in localStorage. index.html reads
// the same key before the first paint, so a change here changes it there.
export const THEME_KEY = 'vite-ui-theme'

export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]
export type Mode = 'light' | 'dark'

export const parseTheme = (stored: string | null): Theme =>
	themes.find((theme) => theme === stored) ?? 'system'

export const resolveTheme = (theme: Theme, prefersDark: boolean): Mode =>
	theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme
