import {
	type ReactNode,
	createContext,
	useContext,
	useEffect,
	useState,
} from 'react'
import {
	DARK_COLOUR_PROBE,
	THEME_KEY,
	type Mode,
	type Theme,
	parseTheme,
	resolveTheme,
} from '@/lib/theme'

type ThemeProviderState = {
	theme: Theme
	// What the page shows: the theme, with "system" read from the OS.
	resolvedTheme: Mode
	setTheme: (theme: Theme) => void
}

const ThemeProviderContext = createContext<ThemeProviderState | undefined>(
	undefined
)

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')
const darkRenders = () => CSS.supports('color', DARK_COLOUR_PROBE)

const storedTheme = () => {
	try {
		return parseTheme(localStorage.getItem(THEME_KEY))
	} catch {
		return 'system'
	}
}

export function ThemeProvider({ children }: { children: ReactNode }) {
	const [theme, setThemeState] = useState<Theme>(storedTheme)
	const [prefersDark, setPrefersDark] = useState(() => darkQuery().matches)
	const resolvedTheme = resolveTheme(theme, prefersDark, darkRenders())

	useEffect(() => {
		const query = darkQuery()
		const onSystem = () => setPrefersDark(query.matches)
		// A key of null is another window clearing all of localStorage.
		const onStorage = (event: StorageEvent) => {
			if (event.key === THEME_KEY || event.key === null)
				setThemeState(storedTheme())
		}
		query.addEventListener('change', onSystem)
		window.addEventListener('storage', onStorage)
		return () => {
			query.removeEventListener('change', onSystem)
			window.removeEventListener('storage', onStorage)
		}
	}, [])

	useEffect(() => {
		const root = window.document.documentElement
		root.classList.remove('light', 'dark')
		root.classList.add(resolvedTheme)
	}, [resolvedTheme])

	const setTheme = (next: Theme) => {
		try {
			localStorage.setItem(THEME_KEY, next)
		} catch {
			// Kept for this visit only, as in a private window.
		}
		setThemeState(next)
	}

	return (
		<ThemeProviderContext.Provider value={{ theme, resolvedTheme, setTheme }}>
			{children}
		</ThemeProviderContext.Provider>
	)
}

export const useTheme = () => {
	const context = useContext(ThemeProviderContext)
	if (context === undefined)
		throw new Error('useTheme must be used within a ThemeProvider')
	return context
}
