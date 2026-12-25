// Draws the app's PNG icons from public/icon.svg:
//   node scripts/make-icons.mjs
// It needs Playwright and its Chromium, installed globally or on NODE_PATH;
// they are not among this repository's dependencies.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// `import` ignores NODE_PATH, so a global Playwright needs `require`.
const { chromium } = createRequire(import.meta.url)('playwright')

const publicDir = new URL('../public/', import.meta.url)
const svg = await readFile(new URL('icon.svg', publicDir), 'utf8')

// A full-bleed icon is square to its edges, for a system that cuts its own
// shape from it, with the art shrunk to `artScale` of the width. A maskable
// icon must keep its letters in a central circle 80% of the width across:
// their furthest corner is 0.53 of the art's width from the centre, so an
// artScale above 0.75 would let a round launcher clip it.
const icons = [
	{ file: 'favicon.png', size: 64 },
	{ file: 'icon-192.png', size: 192 },
	{ file: 'icon-512.png', size: 512 },
	{ file: 'icon-maskable-192.png', size: 192, artScale: 0.72 },
	{ file: 'icon-maskable-512.png', size: 512, artScale: 0.72 },
	{ file: 'apple-touch-icon.png', size: 180, artScale: 0.84 },
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const { file, size, artScale } of icons) {
	await page.setViewportSize({ width: size, height: size })
	await page.setContent(
		`<style>
			body { margin: 0; height: 100vh; display: grid; place-items: center }
			svg { width: ${(artScale ?? 1) * 100}vw }
		</style>${svg}`
	)
	if (artScale) {
		await page.evaluate(() => {
			const ground = document.querySelector('#ground')
			document.body.style.background = getComputedStyle(ground).fill
		})
	}
	await page.screenshot({
		path: fileURLToPath(new URL(file, publicDir)),
		omitBackground: true,
	})
	console.log(`wrote public/${file}`)
}
await browser.close()
