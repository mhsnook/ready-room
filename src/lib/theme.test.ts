import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { DARK_COLOUR_PROBE, THEME_KEY, parseTheme, resolveTheme } from './theme'

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), 'utf8')

describe('parseTheme', () => {
	it('keeps a known theme and falls back to system', () => {
		expect(parseTheme('dark')).toBe('dark')
		expect(parseTheme('light')).toBe('light')
		expect(parseTheme('system')).toBe('system')
		expect(parseTheme(null)).toBe('system')
		expect(parseTheme('sepia')).toBe('system')
	})
})

describe('resolveTheme', () => {
	it('reads system from the OS and keeps a chosen theme', () => {
		expect(resolveTheme('system', true)).toBe('dark')
		expect(resolveTheme('system', false)).toBe('light')
		expect(resolveTheme('light', true)).toBe('light')
		expect(resolveTheme('dark', false)).toBe('dark')
	})

	it('stays light where the browser cannot draw dark mode', () => {
		expect(resolveTheme('dark', true, false)).toBe('light')
		expect(resolveTheme('system', true, false)).toBe('light')
	})
})

// index.html sets the class before the app loads, with its own copy of the
// rule; the app then sets it again, so the two must agree or the page
// would switch theme as it starts.
describe("index.html's theme before the first paint", () => {
	const script = read('../../index.html').match(
		/<script>([\s\S]*?)<\/script>/
	)?.[1]

	const firstPaint = (
		stored: string | null | Error,
		prefersDark: boolean,
		darkRenders: boolean
	) => {
		const classes = new Set<string>()
		runInNewContext(script ?? '', {
			localStorage: {
				getItem: (key: string) => {
					if (stored instanceof Error) throw stored
					return key === THEME_KEY ? stored : null
				},
			},
			matchMedia: () => ({ matches: prefersDark }),
			CSS: {
				supports: (property: string, value: string) =>
					darkRenders && property === 'color' && value === DARK_COLOUR_PROBE,
			},
			document: {
				documentElement: {
					classList: { add: (name: string) => classes.add(name) },
				},
			},
		})
		return [...classes]
	}

	it.each([null, 'system', 'light', 'dark', 'sepia'])(
		'matches resolveTheme for %s',
		(stored) => {
			for (const prefersDark of [false, true]) {
				for (const darkRenders of [false, true]) {
					expect(firstPaint(stored, prefersDark, darkRenders)).toEqual([
						resolveTheme(parseTheme(stored), prefersDark, darkRenders),
					])
				}
			}
		}
	)

	it('follows the OS when localStorage cannot be read', () => {
		expect(firstPaint(new Error('blocked'), true, true)).toEqual(['dark'])
	})

	it('reads the key the app writes', () => {
		expect(script).toContain(`'${THEME_KEY}'`)
	})
})

it('probes dark mode with the colour its @supports uses', () => {
	const query = `@supports (color: ${DARK_COLOUR_PROBE})`
	for (const css of ['../styles/theme.css', '../styles/palettes.css']) {
		expect(read(css), css).toContain(query)
	}
})
