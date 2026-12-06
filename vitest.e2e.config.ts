import { defineConfig } from 'vitest/config'

// The end-to-end tests (e2e/): the dev server with a scripted model, driven
// through its API and its socket. `pnpm test` leaves them out.
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		include: ['e2e/**/*.e2e.ts'],
		globalSetup: ['e2e/server.ts'],
		// One dev server and one crew room for every file.
		fileParallelism: false,
		testTimeout: 60_000,
		hookTimeout: 180_000,
	},
})
