import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), 'utf8')
const theme = read('./theme.css')
const palettes = read('./palettes.css')
const tailwind = readFileSync(
	createRequire(import.meta.url).resolve('tailwindcss/theme.css'),
	'utf8'
)

const shadeDeclarations = (css: string, value: string) =>
	new Map(
		[
			...css.matchAll(
				new RegExp(`(--color-[a-z]+-\\d+):\\s*(${value})\\s*;`, 'g')
			),
		].map(([, name, colour]) => [name, colour.replace(/\s+/g, ' ')])
	)

const darkOrigins = (css: string) =>
	new Map(
		[
			...css.matchAll(
				/(--color-[a-z]+-\d+):\s*oklab\(\s*from\s+(#[0-9a-f]{6}|oklch\([^)]*\))\s/g
			),
		].map(([, name, origin]) => [name, origin])
	)

// Dark mode computes each shade from a copy of its light value, since a
// shade cannot refer to its own variable inside .dark.
describe('the dark shades start from the light ones', () => {
	it('for the app palettes in theme.css', () => {
		const light = shadeDeclarations(theme, '#[0-9a-f]{6}')
		const dark = darkOrigins(theme)
		const shades = [...light].filter(([name]) =>
			/^--color-(graphite|azure)-/.test(name)
		)
		expect(shades).toHaveLength(22)
		for (const [name, colour] of shades) {
			expect(dark.get(name), name).toBe(colour)
		}
	})

	it("for Tailwind's palettes, at the installed version", () => {
		const light = new Map(
			[...shadeDeclarations(tailwind, 'oklch\\([^)]*\\)')].filter(
				([name]) => !name.startsWith('--color-neutral-')
			)
		)
		const dark = darkOrigins(palettes)
		expect(dark.size).toBe(light.size)
		for (const [name, colour] of light) {
			expect(dark.get(name), name).toBe(colour)
		}
	})
})
