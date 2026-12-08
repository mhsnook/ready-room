import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { THEME_KEY, parseTheme, resolveTheme } from './theme'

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
})

// index.html sets the class before the app loads, with its own copy of the
// rule; the app then sets it again, so the two must agree or the page
// would switch theme as it starts.
describe("index.html's theme before the first paint", () => {
	const html = readFileSync(
		new URL('../../index.html', import.meta.url),
		'utf8'
	)
	const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''

	const firstPaint = (stored: string | null, prefersDark: boolean) => {
		const classes = new Set<string>()
		runInNewContext(script, {
			localStorage: {
				getItem: (key: string) => (key === THEME_KEY ? stored : null),
			},
			matchMedia: () => ({ matches: prefersDark }),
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
				expect(firstPaint(stored, prefersDark)).toEqual([
					resolveTheme(parseTheme(stored), prefersDark),
				])
			}
		}
	)

	it('reads the key the app writes', () => {
		expect(script).toContain(`'${THEME_KEY}'`)
	})
})
