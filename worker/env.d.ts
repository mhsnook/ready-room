// Optional secrets, set with `wrangler secret put`, so `wrangler types` only
// knows them when .dev.vars holds them. Merges into the generated Env.
interface Env {
	DEV_ADMIN_EMAIL?: string
	GITHUB_APP_ID?: string
	GITHUB_APP_INSTALLATION_ID?: string
	GITHUB_APP_PRIVATE_KEY?: string
	GITHUB_WEBHOOK_SECRET?: string
	IMAGE_URL_SECRET?: string
	// Not a secret: the dev server's switch for the end-to-end tests, below.
	CREW_FAUX_MODEL?: string
}

// Set only by the dev server for the end-to-end tests (vite.config.ts), and
// read through `env` from cloudflare:workers, and by CrewRoom through its own.
declare namespace Cloudflare {
	interface Env {
		CREW_FAUX_MODEL?: string
	}
}
