import {
	isSharedPlace,
	mainRepo,
	sameRepo,
	type SharedPlaceType,
	type GithubRepoType,
	type ProjectType,
} from '../../shared/crew'

// What a link in an agent's text points at inside the app: a room's document,
// a thread, a message, a shared room, or an issue or pull request on GitHub. remarkCrew turns a bare "#854",
// "sunlo#854" or "owner/name#854" into a `github:` link, so every kind
// reaches CrewText as a link.
export type RefTarget =
	| { kind: 'doc'; id: number }
	// `on` is what came before the "#": a project's key or owner/name.
	| { kind: 'github'; number: number; on?: string }
	// A thread, in any room (threadHref).
	| { kind: 'thread'; root: string }
	// One message, in any room or thread.
	| { kind: 'message'; id: string }
	// A shared room, as in `room:project:sunlo` or `room:ready`.
	| { kind: 'room'; place: SharedPlaceType }

export const githubHref = (number: number, on?: string) =>
	`github:${on ? `${on}#` : ''}${number}`

export function parseRef(href: string): RefTarget | null {
	const doc = /^doc:(\d+)$/i.exec(href)
	if (doc) return { kind: 'doc', id: Number(doc[1]) }
	// Text written before threads lived outside agents' rooms has the room
	// first, as `thread:product-2/<id>`.
	const thread = /^thread:(?:[\w-]+\/)?([\w-]+)$/.exec(href)
	if (thread) return { kind: 'thread', root: thread[1] }
	const message = /^msg:([\w-]+)$/.exec(href)
	if (message) return { kind: 'message', id: message[1] }
	const room = /^room:(.+)$/.exec(href)
	if (room) {
		return isSharedPlace(room[1]) ? { kind: 'room', place: room[1] } : null
	}
	const github = /^github:(?:([\w.-]+(?:\/[\w.-]+)?)#)?(\d+)$/i.exec(href)
	if (!github) return null
	const number = Number(github[2])
	return github[1]
		? { kind: 'github', number, on: github[1] }
		: { kind: 'github', number }
}

// The documents a message's text links to, in the order it first names
// them.
export const documentIds = (text: string) => [
	...new Set(
		[...text.matchAll(/\]\(\s*<?([^)\s>]+)/g)].flatMap(([, href]) => {
			const ref = parseRef(href)
			return ref?.kind === 'doc' ? [ref.id] : []
		})
	),
]

// The repository a GitHub reference means, or null when it means none, and
// it stays plain text. "owner/name#854" is that repository; "sunlo#854" is
// the project's main repository. A bare "#854" is the main repository of the
// project whose room it is written in (`scope`); outside a project's room it
// links only while one project has a repository.
export function resolveGithubRef(
	target: Extract<RefTarget, { kind: 'github' }>,
	projects: Array<Pick<ProjectType, 'key' | 'repos'>>,
	scope: string | null
): (GithubRepoType & { number: number }) | null {
	const at = (project: Pick<ProjectType, 'key' | 'repos'> | undefined) => {
		const repo = project && mainRepo(project)
		return project && repo
			? { project: project.key, repo, number: target.number }
			: null
	}
	const { on } = target
	if (on?.includes('/')) {
		const owner = projects.find((project) =>
			project.repos.some((repo) => sameRepo(repo, on))
		)
		return {
			project: owner?.key ?? '',
			repo: owner?.repos.find((repo) => sameRepo(repo, on)) ?? on,
			number: target.number,
		}
	}
	if (on) return at(projects.find((project) => project.key === on))
	if (scope) return at(projects.find((project) => project.key === scope))
	const withRepos = projects.filter((project) => project.repos.length)
	return withRepos.length === 1 ? at(withRepos[0]) : null
}
