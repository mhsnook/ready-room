// Optional secrets, set with `wrangler secret put`, so `wrangler types` only
// knows them when .dev.vars holds them. Merges into the generated Env.
interface Env {
	DEV_ADMIN_EMAIL?: string
	GITHUB_APP_ID?: string
	GITHUB_APP_INSTALLATION_ID?: string
	GITHUB_APP_PRIVATE_KEY?: string
	GITHUB_WEBHOOK_SECRET?: string
	IMAGE_URL_SECRET?: string
	// Only the end-to-end tests' dev server sets it (vite.config.ts), since
	// it runs every test in one room within the hour.
	AGENT_WAKES_PER_HOUR?: string
}

// Set only by the dev server for the end-to-end tests (vite.config.ts), and
// read through `env` from cloudflare:workers.
declare namespace Cloudflare {
	interface Env {
		CREW_FAUX_MODEL?: string
	}
}
