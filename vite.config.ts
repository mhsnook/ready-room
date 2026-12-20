import process from 'node:process'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { cloudflare, type WorkerConfig } from '@cloudflare/vite-plugin'
import { flue, flueWorkerConfig } from '@flue/vite'
import { FAUX_WEBHOOK_SECRET } from './e2e/crew'

// Flue adds a Durable Object binding per agent (FLUE_COMMAND1_AGENT, ...) to
// the top-level config only, and `previews` inherits nothing, so without
// this a preview's agent routes answer route_not_found.
function withPreviewBindings(flueConfig: (config: WorkerConfig) => void) {
	return (config: WorkerConfig) => {
		flueConfig(config)
		if (faux) {
			config.vars = {
				DEV_ADMIN_EMAIL: 'admin@example.test',
				...config.vars,
				CREW_FAUX_MODEL: 'on',
				GITHUB_WEBHOOK_SECRET: FAUX_WEBHOOK_SECRET,
			}
		}
		if (!config.previews) return
		const own = config.previews.durable_objects?.bindings ?? []
		const names = new Set(own.map((binding) => binding.name))
		config.previews.durable_objects = {
			...config.previews.durable_objects,
			bindings: [
				...own,
				...(config.durable_objects?.bindings ?? []).filter(
					(binding) => !names.has(binding.name)
				),
			],
		}
	}
}

// The end-to-end tests (e2e/) run the dev server with a scripted model in
// place of Workers AI (worker/faux-model.ts), and state of their own.
const faux =
	process.env.CREW_FAUX_MODEL === 'on' && !process.argv.includes('build')

// The crew room reads this file to see which commit is live (worker/crew/
// github-log.ts, liveCommit). Workers Builds sets WORKERS_CI_COMMIT_SHA.
const versionFile: Plugin = {
	name: 'version-file',
	apply: 'build',
	applyToEnvironment: (environment) => environment.name === 'client',
	generateBundle() {
		this.emitFile({
			type: 'asset',
			fileName: 'version.json',
			source: JSON.stringify({
				commit: process.env.WORKERS_CI_COMMIT_SHA ?? null,
			}),
		})
	},
}

export default defineConfig({
	plugins: [
		versionFile,
		// Vitest shares this config, and the Cloudflare plugin would start
		// workerd for every unit test run.
		...(process.env.VITEST
			? []
			: [
					flue({ providers: ['cloudflare'] }),
					cloudflare({
						config: withPreviewBindings(flueWorkerConfig()),
						// The AI binding always runs remotely, which needs `wrangler
						// login`. ADMIN_REMOTE_BINDINGS=false starts without it: the
						// crew room works, but CLEF and every agent run fail.
						remoteBindings: process.env.ADMIN_REMOTE_BINDINGS !== 'false',
						...(faux && process.env.CREW_STATE_DIR
							? { persistState: { path: process.env.CREW_STATE_DIR } }
							: {}),
					}),
				]),
		tailwindcss(),
		tanstackRouter({ autoCodeSplitting: true }),
		react(),
		babel({ presets: [reactCompilerPreset()] }),
	],
	resolve: {
		tsconfigPaths: true,
	},
	server: {
		port: 5174,
		strictPort: true,
	},
})
