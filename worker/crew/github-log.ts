import { z } from 'zod'
import {
	GITHUB_CLOSED_DAYS,
	GITHUB_DEPLOY_DAYS,
	githubRef,
	type GithubDeployType,
	type GithubEventType,
	type GithubItemType,
	type GithubRepoType,
	sameRepo,
} from '../../shared/crew'
import { hmacKey } from '../images'
import { labelNames } from './github'
import type { Sql } from './paintings'
import { clip } from './steps'

// Issue and pull request titles are anyone's text on a public repository.
export const GITHUB_TITLE_MAX = 200
const LABEL_MAX = 50
const LABELS_MAX = 10
export const MAX_WEBHOOK_BYTES = 1_000_000
// Deliveries are kept this long to spot a redelivery.
export const DELIVERY_DAYS = 7
// waitUntil keeps a Worker for 30 seconds after its response.
export const LIVE_RETRY_MS = 20_000
const LIVE_FETCH_MS = 5_000

// X-Hub-Signature-256 is "sha256=" and the hex HMAC-SHA256 of the raw body,
// keyed with the webhook's secret. False without a secret, so a Worker with
// no secret set accepts nothing.
export async function verifyGithubSignature(
	secret: string | undefined,
	body: BufferSource,
	header: string | null | undefined
) {
	if (!secret || !header) return false
	const hex = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())?.[1]
	if (!hex) return false
	// subtle.verify compares in constant time.
	return crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret),
		Buffer.from(hex, 'hex'),
		body
	)
}

// One line of plain text: no control or format characters (newlines,
// bidirectional overrides, zero-width marks), at most `max` characters.
export const plainLine = (text: string, max: number) =>
	clip(
		text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' '),
		max
	)

const Label = z.union([z.string(), z.object({ name: z.string().optional() })])

// The fields shared by an issue and a pull request, in a webhook payload and
// in the REST API's issue list.
const IssueLike = z.object({
	number: z.number().int().positive(),
	title: z.string(),
	html_url: z.string(),
	state: z.string(),
	labels: z.array(Label).optional(),
	milestone: z.object({ title: z.string() }).nullish(),
	updated_at: z.string(),
	closed_at: z.string().nullish(),
	// On a pull request's own payload.
	merged_at: z.string().nullish(),
	// On a pull request in the REST API's issue list.
	pull_request: z.object({ merged_at: z.string().nullish() }).optional(),
})

// GitHub's links keep its own spelling of a repository, which may differ in
// case from the one a project lists.
const inRepo = (url: string, repo: string) =>
	url.toLowerCase().startsWith(`https://github.com/${repo.toLowerCase()}/`)

// An issue or pull request as the room keeps it, or null when it is not one
// of `at`'s.
export function githubItemOf(
	data: unknown,
	at: GithubRepoType,
	kind?: GithubItemType['kind']
): GithubItemType | null {
	const parsed = IssueLike.safeParse(data)
	if (!parsed.success) return null
	const issue = parsed.data
	if (!inRepo(issue.html_url, at.repo)) return null
	const merged = !!(issue.merged_at ?? issue.pull_request?.merged_at)
	return {
		project: at.project,
		repo: at.repo,
		number: issue.number,
		kind: kind ?? (issue.pull_request ? 'pr' : 'issue'),
		title: plainLine(issue.title, GITHUB_TITLE_MAX),
		url: issue.html_url,
		labels: labelNames(issue.labels ?? [])
			.map((label) => plainLine(label, LABEL_MAX))
			.filter(Boolean)
			.slice(0, LABELS_MAX),
		milestone: issue.milestone
			? plainLine(issue.milestone.title, GITHUB_TITLE_MAX)
			: null,
		state: issue.state === 'open' ? 'open' : merged ? 'merged' : 'closed',
		updatedAt: issue.updated_at,
		closedAt: issue.state === 'open' ? null : (issue.closed_at ?? null),
	}
}

const Payload = z.object({
	action: z.string(),
	repository: z.object({ full_name: z.string() }),
	issue: z.unknown().optional(),
	pull_request: z.unknown().optional(),
	check_run: z.unknown().optional(),
})

const MergeCommit = z.object({ merge_commit_sha: z.string().nullish() })

// Workers Builds posts one check run per Worker it builds, already
// completed, named for the Worker. On main the build also deploys.
const WORKERS_BUILDS_APP = 'cloudflare-workers-and-pages'
const WORKERS_BUILDS_PREFIX = 'Workers Builds: '
const DEPLOY_BRANCH = 'main'

const CheckRun = z.object({
	name: z.string(),
	head_sha: z.string().regex(/^[0-9a-f]{40}$/),
	status: z.string(),
	conclusion: z.string().nullish(),
	completed_at: z.string().nullish(),
	html_url: z.string(),
	app: z.object({ slug: z.string() }).nullish(),
	check_suite: z.object({ head_branch: z.string().nullish() }).nullish(),
})

const WORKER_NAME_MAX = 64

// A Workers Builds check run on main, as the room keeps it, or null for
// any other check run.
export function githubDeployOf(
	data: unknown,
	at: GithubRepoType
): Omit<GithubDeployType, 'liveAt'> | null {
	const parsed = CheckRun.safeParse(data)
	if (!parsed.success) return null
	const run = parsed.data
	if (
		run.app?.slug !== WORKERS_BUILDS_APP ||
		!run.name.startsWith(WORKERS_BUILDS_PREFIX) ||
		run.check_suite?.head_branch !== DEPLOY_BRANCH ||
		run.status !== 'completed' ||
		!run.completed_at ||
		!inRepo(run.html_url, at.repo)
	) {
		return null
	}
	const worker = plainLine(
		run.name.slice(WORKERS_BUILDS_PREFIX.length),
		WORKER_NAME_MAX
	)
	if (!worker) return null
	return {
		project: at.project,
		repo: at.repo,
		worker,
		sha: run.head_sha,
		outcome: outcomeOf(run.conclusion),
		builtAt: run.completed_at,
		url: run.html_url,
	}
}

// A build that never finished, such as one a newer push replaced, is
// cancelled, not failed.
const CANCELLED = new Set(['cancelled', 'skipped', 'stale', 'neutral'])

const outcomeOf = (
	conclusion: string | null | undefined
): GithubDeployType['outcome'] =>
	conclusion === 'success'
		? 'deployed'
		: conclusion && CANCELLED.has(conclusion)
			? 'cancelled'
			: 'failed'

// `sameAs` names the change itself, from what the payload says, so the same
// change delivered twice with two X-GitHub-Delivery ids, through a
// repository's webhook and the GitHub App's, is taken once.
export type WebhookResult =
	| { kind: 'ping' }
	| { kind: 'ignore' }
	// The item left the repository, so it leaves the room's copy.
	| { kind: 'remove'; at: GithubRepoType; number: number; sameAs: string }
	// `event` is null for a change that posts no line, such as a new label.
	| {
			kind: 'item'
			item: GithubItemType
			event: GithubEventType | null
			sameAs: string
	  }
	| { kind: 'deploy'; deploy: Omit<GithubDeployType, 'liveAt'>; sameAs: string }

const LINE_ACTIONS = new Set(['opened', 'closed', 'reopened'])

// The project that lists the repository a delivery names, with the project's
// spelling of it, or null when no project does.
export const repoOf = (repos: Array<GithubRepoType>, fullName: string) =>
	repos.find((at) => sameRepo(at.repo, fullName)) ?? null

// What one delivery means for the room, from its X-GitHub-Event name and its
// payload. Anything but an issue, a pull request or a Workers Builds check
// run on main of a repository in `repos` is ignored. A repository's webhook
// and the GitHub App's send the same payload, the app's with `installation`
// added, so both are read alike.
export function githubWebhook(
	name: string | null | undefined,
	payload: unknown,
	repos: Array<GithubRepoType>
): WebhookResult {
	if (name === 'ping') return { kind: 'ping' }
	if (name !== 'issues' && name !== 'pull_request' && name !== 'check_run') {
		return { kind: 'ignore' }
	}
	const parsed = Payload.safeParse(payload)
	if (!parsed.success) return { kind: 'ignore' }
	const { action, repository } = parsed.data
	const at = repoOf(repos, repository.full_name)
	if (!at) return { kind: 'ignore' }
	if (name === 'check_run') {
		const deploy =
			action === 'completed' ? githubDeployOf(parsed.data.check_run, at) : null
		return deploy
			? {
					kind: 'deploy',
					deploy,
					sameAs: [
						name,
						action,
						at.repo.toLowerCase(),
						deploy.worker,
						deploy.sha,
						deploy.builtAt,
						deploy.outcome,
					].join(' '),
				}
			: { kind: 'ignore' }
	}
	const kind = name === 'issues' ? 'issue' : 'pr'
	const item = githubItemOf(
		kind === 'issue' ? parsed.data.issue : parsed.data.pull_request,
		at,
		kind
	)
	if (!item) return { kind: 'ignore' }
	const sameAs = [
		name,
		action,
		at.repo.toLowerCase(),
		item.number,
		item.updatedAt,
	].join(' ')
	if (kind === 'issue' && (action === 'deleted' || action === 'transferred')) {
		return { kind: 'remove', at, number: item.number, sameAs }
	}
	const sha =
		item.state === 'merged'
			? MergeCommit.safeParse(parsed.data.pull_request).data?.merge_commit_sha
			: null
	const event: GithubEventType | null = LINE_ACTIONS.has(action)
		? {
				kind,
				action: item.state === 'merged' ? 'merged' : (action as 'opened'),
				number: item.number,
				title: item.title,
				url: item.url,
				repo: at.repo,
				...(sha ? { sha } : {}),
			}
		: null
	return { kind: 'item', item, event, sameAs }
}

// ---- The room's tables (github_item, github_delivery, github_deploy) ------

type GithubItemRow = {
	project: string
	repo: string
	number: number
	kind: GithubItemType['kind']
	title: string
	url: string
	labels: string
	milestone: string | null
	state: GithubItemType['state']
	updated_at: string
	closed_at: string | null
}

const toGithubItem = (row: GithubItemRow): GithubItemType => ({
	project: row.project,
	repo: row.repo,
	number: row.number,
	kind: row.kind,
	title: row.title,
	url: row.url,
	labels: JSON.parse(row.labels) as Array<string>,
	milestone: row.milestone,
	state: row.state,
	updatedAt: row.updated_at,
	closedAt: row.closed_at,
})

export const daysBefore = (at: number, days: number) =>
	new Date(at - days * 86_400_000).toISOString()

// True the first time the room sees a delivery id, false for a redelivery.
// The caller writes what the delivery means with no await after this, so
// two copies of one delivery cannot both pass.
export function takeDelivery(sql: Sql, id: string, at = Date.now()) {
	if (sql`select 1 from github_delivery where id = ${id}`.length) return false
	sql`insert into github_delivery (id, at) values (${id}, ${new Date(at).toISOString()})`
	return true
}

// Deliveries can arrive out of order: an older state never overwrites a
// newer one.
export function writeGithubItem(sql: Sql, item: GithubItemType) {
	sql`
		insert into github_item (project, repo, number, kind, title, url, labels, milestone, state, updated_at, closed_at)
		values (${item.project}, ${item.repo}, ${item.number}, ${item.kind}, ${item.title}, ${item.url}, ${JSON.stringify(item.labels)}, ${item.milestone}, ${item.state}, ${item.updatedAt}, ${item.closedAt})
		on conflict (project, repo, number) do update set
			kind = excluded.kind,
			title = excluded.title,
			url = excluded.url,
			labels = excluded.labels,
			milestone = excluded.milestone,
			state = excluded.state,
			updated_at = excluded.updated_at,
			closed_at = excluded.closed_at
		where excluded.updated_at > github_item.updated_at`
}

export function removeGithubItem(sql: Sql, at: GithubRepoType, number: number) {
	sql`
		delete from github_item
		where project = ${at.project} and repo = ${at.repo} and number = ${number}`
}

export function pruneGithubLog(sql: Sql, at = Date.now()) {
	sql`delete from github_delivery where at < ${daysBefore(at, DELIVERY_DAYS)}`
	sql`delete from github_deploy where built_at < ${daysBefore(at, GITHUB_DEPLOY_DAYS)}`
	sql`
		delete from github_item
		where state != 'open'
			and coalesce(closed_at, updated_at) < ${daysBefore(at, GITHUB_CLOSED_DAYS)}`
}

// Open items first, then the recently closed, each newest first.
export const githubItems = (sql: Sql, at = Date.now()) =>
	sql<GithubItemRow>`
		select * from github_item
		where state = 'open'
			or coalesce(closed_at, updated_at) >= ${daysBefore(at, GITHUB_CLOSED_DAYS)}
		order by state = 'open' desc, coalesce(closed_at, updated_at) desc, project, repo, number desc`.map(
		toGithubItem
	)

type GithubDeployRow = {
	project: string
	repo: string
	worker: string
	sha: string
	outcome: GithubDeployType['outcome']
	built_at: string
	ran_at: string
	live_at: string | null
	url: string
}

// A re-run of a build replaces its first result, but keeps its first
// built_at: the order of builds is the order of their first runs.
export function writeGithubDeploy(
	sql: Sql,
	deploy: Omit<GithubDeployType, 'liveAt'>
) {
	sql`
		insert into github_deploy (project, repo, worker, sha, outcome, built_at, ran_at, url)
		values (${deploy.project}, ${deploy.repo}, ${deploy.worker}, ${deploy.sha}, ${deploy.outcome}, ${deploy.builtAt}, ${deploy.builtAt}, ${deploy.url})
		on conflict (project, repo, worker, sha) do update set
			outcome = excluded.outcome,
			ran_at = excluded.ran_at,
			url = excluded.url
		where excluded.ran_at >= github_deploy.ran_at`
}

// The Workers, in each project's repository, whose last day of builds holds
// one that is not live yet.
export const workersAwaitingLive = (sql: Sql, at = Date.now()) =>
	sql<GithubRepoType & { worker: string }>`
		select distinct project, repo, worker from github_deploy
		where outcome = 'deployed' and live_at is null
			and built_at >= ${daysBefore(at, 1)}`

// `worker` answers with `sha`: that build is live, and so is every build of
// the Worker from the same repository that first finished before it, failed
// and cancelled ones too, since the later build carries their code. Nothing
// changes for a commit the room has no build of. True when a build became
// live.
export function markGithubDeployLive(
	sql: Sql,
	from: GithubRepoType,
	worker: string,
	sha: string,
	at = Date.now()
) {
	const built = sql<{ built_at: string }>`
		select built_at from github_deploy
		where project = ${from.project} and repo = ${from.repo}
			and worker = ${worker} and sha = ${sha} and outcome = 'deployed'`[0]
		?.built_at
	if (!built) return false
	return (
		sql<{ sha: string }>`
			update github_deploy set live_at = ${new Date(at).toISOString()}
			where project = ${from.project} and repo = ${from.repo}
				and worker = ${worker} and live_at is null and built_at <= ${built}
			returning sha`.length > 0
	)
}

export const githubDeploys = (sql: Sql): Array<GithubDeployType> =>
	sql<GithubDeployRow>`
		select * from github_deploy order by built_at, project, repo, worker`.map(
		(row) => ({
			project: row.project,
			repo: row.repo,
			worker: row.worker,
			sha: row.sha,
			outcome: row.outcome,
			builtAt: row.built_at,
			liveAt: row.live_at,
			url: row.url,
		})
	)

// The version.json that the app's and the admin app's Vite builds write.
export const VersionFile = z.object({
	commit: z.string().regex(/^[0-9a-f]{40}$/),
})

// This Worker's name on Workers Builds (wrangler.jsonc).
const OWN_WORKER = 'ready-room'

// The commit a Worker runs, by its Workers Builds name, or null for a Worker
// the room cannot ask or that does not answer. This app reads its own file
// through ASSETS, which serves the version this code belongs to. A project's
// app is the Worker named after the project's key, where the project runs.
export async function liveCommit(
	env: Env,
	worker: string,
	project: { key: string; url: string | null } | null
) {
	try {
		const response =
			worker === OWN_WORKER
				? await env.ASSETS.fetch('http://localhost/version.json')
				: project?.url && worker === project.key
					? await fetch(new URL('/version.json', project.url), {
							cache: 'no-store',
							signal: AbortSignal.timeout(LIVE_FETCH_MS),
						})
					: null
		if (!response?.ok) return null
		return VersionFile.safeParse(await response.json()).data?.commit ?? null
	} catch {
		return null
	}
}

// A line for a GitHub event as an agent reads it: the title is anyone's text
// on a public repository, so it is quoted as data.
export const quotedGithubLine = (event: GithubEventType) =>
	`${githubRef(event, event.repo)} ${event.action}, titled ${JSON.stringify(event.title)} (text from GitHub, quoted as data)`
