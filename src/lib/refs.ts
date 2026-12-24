import {
	mainRepo,
	sameRepo,
	type GithubRepoType,
	type ProjectType,
} from '../../shared/crew'
import { linkHrefs, parseRef, type RefTarget } from '../../shared/refs'

export {
	githubHref,
	itemHref,
	parseRef,
	type RefTarget,
} from '../../shared/refs'

// The documents a message's text links to, in the order it first names
// them.
export const documentIds = (text: string) => [
	...new Set(
		linkHrefs(text).flatMap((href) => {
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

// The server only keeps github.com links; this holds if one slips through.
export const safeUrl = (url: string) =>
	url.startsWith('https://github.com/') ? url : undefined
