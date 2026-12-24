import { createAppAuth } from '@octokit/auth-app'
import { Octokit } from '@octokit/core'
import { draftTitle, type GithubDraftType } from '../../shared/crew'
import { ITEM_REFS, linkHrefs, parseRef } from '../../shared/refs'

// The most open Dependabot alerts one request returns.
export const ALERTS_PAGE = 100

// Every issue the crew files carries this label.
export const ISSUE_LABEL = 'from-crew'
// Loop guards for one run: cards drafted for GitHub, and direct edits.
export const DRAFTS_PER_RUN = 5
export const EDITS_PER_RUN = 20

export type Filed = { number: number; url: string }

export type IssueChange = {
	title?: string
	body?: string
	labels?: Array<string>
	// Null takes the issue out of its milestone.
	milestone?: number | null
	state?: 'open' | 'closed'
}

export type MilestoneChange = {
	title?: string
	description?: string
	// YYYY-MM-DD.
	dueOn?: string
	state?: 'open' | 'closed'
}

type Request = Octokit['request']
type IssueData = {
	number: number
	title: string
	body?: string | null
	state: string
	html_url: string
	updated_at: string
	labels: Array<string | { name?: string }>
	milestone: { number: number; title: string } | null
	pull_request?: { merged_at?: string | null }
}
type MilestoneData = {
	number: number
	title: string
	description: string | null
	state: string
	due_on: string | null
	open_issues: number
	closed_issues: number
	html_url: string
}

export const labelNames = (labels: IssueData['labels']) =>
	labels.flatMap((label) =>
		typeof label === 'string' ? [label] : label.name ? [label.name] : []
	)

const toIssue = (data: IssueData) => ({
	number: data.number,
	title: data.title,
	state: data.state,
	url: data.html_url,
	updatedAt: data.updated_at,
	labels: labelNames(data.labels),
	milestone: data.milestone
		? { number: data.milestone.number, title: data.milestone.title }
		: null,
	// Set for a pull request, which GitHub lists as an issue too.
	pullRequest: data.pull_request
		? { merged: !!data.pull_request.merged_at }
		: null,
})

// How far an issue's task list is ticked: its `- [x]` and `- [ ]` lines,
// outside fenced code.
export function checklistOf(body: string | null | undefined) {
	const lines = (body ?? '')
		.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1/gm, '')
		.split('\n')
	let done = 0
	let total = 0
	for (const line of lines) {
		const box = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(line)
		if (!box) continue
		total++
		if (box[1] !== ' ') done++
	}
	return { done, total }
}

const toMilestone = (data: MilestoneData) => ({
	number: data.number,
	title: data.title,
	description: data.description ?? '',
	state: data.state,
	dueOn: data.due_on?.slice(0, 10) ?? null,
	openIssues: data.open_issues,
	closedIssues: data.closed_issues,
	url: data.html_url,
})

// GitHub takes a due date as a timestamp, and keeps its date.
const dueOn = (date: string) => `${date}T12:00:00Z`

export const githubConfigured = (
	env: Env
): env is Env & {
	GITHUB_APP_ID: string
	GITHUB_APP_INSTALLATION_ID: string
	GITHUB_APP_PRIVATE_KEY: string
} =>
	!!env.GITHUB_APP_ID &&
	!!env.GITHUB_APP_INSTALLATION_ID &&
	!!env.GITHUB_APP_PRIVATE_KEY

// Null when the GitHub App secrets are not set: agents then get no
// GitHub tools at all.
export function githubFor(env: Env, repository: string) {
	if (!githubConfigured(env)) return null
	if (env.GITHUB_APP_PRIVATE_KEY.includes('BEGIN RSA PRIVATE KEY')) {
		throw new Error(
			'GITHUB_APP_PRIVATE_KEY is in PKCS#1 format; Workers need PKCS#8 (README.md, "GitHub: milestones and epics")'
		)
	}
	const octokit = new Octokit({
		authStrategy: createAppAuth,
		auth: {
			appId: env.GITHUB_APP_ID,
			installationId: env.GITHUB_APP_INSTALLATION_ID,
			privateKey: env.GITHUB_APP_PRIVATE_KEY,
		},
	})
	return githubClient(octokit.request, repository)
}

export type GithubClient = ReturnType<typeof githubClient>

export function githubClient(request: Request, repository: string) {
	const [owner, repo] = repository.split('/')
	const at = { owner, repo }

	return {
		// Publishes a draft the admin filed from its card.
		async file(draft: GithubDraftType): Promise<Filed> {
			if (draft.type === 'issue') {
				const { data } = await request('POST /repos/{owner}/{repo}/issues', {
					...at,
					title: draft.title,
					body: draft.body,
					labels: [...new Set([...draft.labels, ISSUE_LABEL])],
					milestone: draft.milestone ?? undefined,
				})
				return { number: data.number, url: data.html_url }
			}
			if (draft.type === 'milestone') {
				const { data } = await request(
					'POST /repos/{owner}/{repo}/milestones',
					{
						...at,
						title: draft.title,
						description: draft.description,
						due_on: draft.dueOn ? dueOn(draft.dueOn) : undefined,
					}
				)
				return { number: data.number, url: data.html_url }
			}
			const { data } = await request(
				'POST /repos/{owner}/{repo}/issues/{issue_number}/comments',
				{ ...at, issue_number: draft.issue, body: draft.body }
			)
			return { number: draft.issue, url: data.html_url }
		},

		async editIssue(issueNumber: number, change: IssueChange) {
			const { data } = await request(
				'PATCH /repos/{owner}/{repo}/issues/{issue_number}',
				{ ...at, issue_number: issueNumber, ...change }
			)
			return toIssue(data)
		},

		async editMilestone(milestoneNumber: number, change: MilestoneChange) {
			const { dueOn: due, ...rest } = change
			const { data } = await request(
				'PATCH /repos/{owner}/{repo}/milestones/{milestone_number}',
				{
					...at,
					milestone_number: milestoneNumber,
					...rest,
					...(due === undefined ? {} : { due_on: dueOn(due) }),
				}
			)
			return toMilestone(data)
		},

		// An issue with its body and its latest comments.
		async readIssue(issueNumber: number) {
			const [{ data: issue }, { data: comments }] = await Promise.all([
				request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
					...at,
					issue_number: issueNumber,
				}),
				request('GET /repos/{owner}/{repo}/issues/{issue_number}/comments', {
					...at,
					issue_number: issueNumber,
					per_page: 30,
				}),
			])
			return {
				...toIssue(issue),
				body: issue.body ?? '',
				comments: comments.map((comment) => ({
					author: comment.user?.login ?? 'unknown',
					at: comment.created_at,
					body: comment.body ?? '',
				})),
			}
		},

		// The first `perPage` comments on an issue or pull request, as GitHub
		// returns them, oldest first.
		async comments(issueNumber: number, perPage: number) {
			const { data } = await request(
				'GET /repos/{owner}/{repo}/issues/{issue_number}/comments',
				{ ...at, issue_number: issueNumber, per_page: perPage }
			)
			return data as Array<unknown>
		},

		// Null when the repository has no milestone with that number.
		async milestone(milestoneNumber: number) {
			try {
				const { data } = await request(
					'GET /repos/{owner}/{repo}/milestones/{milestone_number}',
					{ ...at, milestone_number: milestoneNumber }
				)
				return toMilestone(data)
			} catch (error) {
				if ((error as { status?: number }).status === 404) return null
				throw error
			}
		},

		async milestones(state: 'open' | 'all') {
			const { data } = await request('GET /repos/{owner}/{repo}/milestones', {
				...at,
				state,
				per_page: 100,
			})
			return (data as Array<MilestoneData>).map(toMilestone)
		},

		// The open epics, each with its milestone and how far its checklist
		// is ticked.
		async epics() {
			const { data } = await request('GET /repos/{owner}/{repo}/issues', {
				...at,
				state: 'open',
				labels: 'epic',
				sort: 'updated',
				per_page: 100,
			})
			return (data as Array<IssueData>)
				.filter((issue) => !issue.pull_request)
				.map((issue) => ({
					...toIssue(issue),
					checklist: checklistOf(issue.body),
				}))
		},

		// Open epics, or every issue and pull request updated since a time.
		async issues(query: { labels?: string; since?: string }) {
			const { data } = await request('GET /repos/{owner}/{repo}/issues', {
				...at,
				state: query.since ? 'all' : 'open',
				labels: query.labels,
				since: query.since,
				sort: 'updated',
				per_page: 100,
			})
			return (data as Array<IssueData>).map(toIssue)
		},

		// Issues and pull requests as GitHub returns them, newest first, up to
		// `pages` pages of 100: every open one, or every one updated since a
		// time. `complete` is false when there were more.
		async issuePages(query: {
			state: 'open' | 'all'
			since?: string
			pages: number
		}) {
			const items: Array<unknown> = []
			for (let page = 1; page <= query.pages; page++) {
				// One page at a time: a short page is the last one.
				// oxlint-disable-next-line no-await-in-loop
				const { data } = await request('GET /repos/{owner}/{repo}/issues', {
					...at,
					state: query.state,
					since: query.since,
					sort: 'updated',
					per_page: 100,
					page,
				})
				items.push(...data)
				if (data.length < 100) return { items, complete: true }
			}
			return { items, complete: false }
		},

		// One page of the open Dependabot alerts, newest first, as GitHub
		// returns them (worker/crew/security.ts), optionally of some
		// severities only. Needs the App's "Dependabot alerts: read".
		async dependabotAlerts(severity?: string): Promise<Array<unknown>> {
			const { data } = await request(
				'GET /repos/{owner}/{repo}/dependabot/alerts',
				{ ...at, state: 'open', severity, per_page: ALERTS_PAGE }
			)
			return data
		},
	}
}

// Lower-cased, as findPersonalData compares them. Each username maps to the
// keys of the projects whose database has it.
export type PeopleIndex = {
	usernames: Map<string, Array<string>>
	uids: Set<string>
}

// A username that the text holds only as an ordinary word, which a check
// lets through and names to the admin.
export type UsernameWord = { word: string; projects: Array<string> }

export type PersonalDataCheck =
	| { refused: string }
	| { refused: null; plain: Array<UsernameWord> }

const EMAIL_PATTERN = /[^\s@<>()"']+@[^\s@<>()"']+\.[^\s@<>()"']+/
const UUID_PATTERN =
	/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
const WORD = /[\p{L}\p{N}]+/gu
const FIRST_WORD = /[\p{L}\p{N}]+/u
const ENDS_IN_WORD = /[\p{L}\p{N}]$/u
const STARTS_WITH_WORD = /^[\p{L}\p{N}]/u

let englishWords: Promise<Set<string>> | null = null
const loadEnglishWords = () =>
	(englishWords ??= import('./english-words').then(
		({ ENGLISH_WORDS }) => new Set(ENGLISH_WORDS.split(' ')),
		(error: unknown) => {
			englishWords = null
			throw error
		}
	))

// Usernames by the first word in them, so a text is read once however many
// usernames there are. A username with no letter or digit in it, such as
// one of emoji, has no first word and is searched for on its own.
type UsernameLookup = {
	byWord: Map<string, Array<{ username: string; offset: number }>>
	wordless: Array<string>
}
const lookups = new WeakMap<PeopleIndex, UsernameLookup>()

function lookupOf(people: PeopleIndex) {
	let lookup = lookups.get(people)
	if (lookup) return lookup
	lookup = { byWord: new Map(), wordless: [] }
	for (const username of people.usernames.keys()) {
		const first = FIRST_WORD.exec(username)
		if (!first) {
			if (username) lookup.wordless.push(username)
			continue
		}
		const entry = { username, offset: first.index }
		const list = lookup.byWord.get(first[0])
		if (list) list.push(entry)
		else lookup.byWord.set(first[0], [entry])
	}
	lookups.set(people, lookup)
	return lookup
}

// Whether `username` stands at `start` in `text` as a whole word.
const wholeAt = (text: string, username: string, start: number) =>
	start >= 0 &&
	text.startsWith(username, start) &&
	!ENDS_IN_WORD.test(text.slice(Math.max(0, start - 2), start)) &&
	!STARTS_WITH_WORD.test(
		text.slice(start + username.length, start + username.length + 2)
	)

// Lower-cased words of names the admin's own text uses, which are never
// taken for a user's name: the crew's names and handles, the projects' keys
// and names, the admin's own name. The admin's name is their Access email,
// so only what comes before the @ counts, or "gmail" and "com" would pass.
export const namedWords = (names: Array<string>) =>
	new Set(
		names.flatMap((name) =>
			Array.from(
				name.replace(/@.*/s, '').normalize('NFC').toLowerCase().matchAll(WORD),
				(m) => m[0]
			)
		)
	)

// The repo is public, so an issue must not identify one of a project's users.
// An email address, a user's id, a username written as a handle (@name) and a
// distinctive username refuse the text. A username that is an ordinary
// English word, or a word in `names`, passes where it is a plain word, and
// comes back in `plain`.
export async function findPersonalData(
	text: string,
	people: PeopleIndex,
	names: Set<string>
): Promise<PersonalDataCheck> {
	const email = text.match(EMAIL_PATTERN)
	if (email) return { refused: `an email address (${email[0]})` }
	for (const uuid of text.match(UUID_PATTERN) ?? []) {
		if (people.uids.has(uuid.toLowerCase())) {
			return { refused: `a user id (${uuid})` }
		}
	}
	const lowered = text.normalize('NFC').toLowerCase()
	const lookup = lookupOf(people)
	for (const username of lookup.wordless) {
		if (lowered.includes(username)) {
			return { refused: `the username "${username}"` }
		}
	}
	const found = new Set<string>()
	for (const match of lowered.matchAll(WORD)) {
		for (const { username, offset } of lookup.byWord.get(match[0]) ?? []) {
			const start = match.index - offset
			if (!wholeAt(lowered, username, start)) continue
			if (lowered[start - 1] === '@') {
				return {
					refused: `a username written as a handle (@${username})`,
				}
			}
			found.add(username)
		}
	}
	const plain: Array<UsernameWord> = []
	for (const username of found) {
		const ordinary =
			names.has(username) ||
			(/^[a-z]+$/.test(username) && (await loadEnglishWords()).has(username))
		if (!ordinary) return { refused: `the username "${username}"` }
		plain.push({
			word: username,
			projects: people.usernames.get(username) ?? [],
		})
	}
	return { refused: null, plain }
}

// The refusal for text that would publish personal data on the public
// repository; the agent or the admin takes it out and tries again.
export const personalDataRefusal = (outcome: string, found: string) =>
	`${outcome}: it contains ${found}, and the repository is public. Take it out, describing people by counts or patterns instead.`

// Links to the app's own documents, threads, messages, rooms and items,
// which lead nowhere on GitHub.
export const appLinksIn = (text: string) => [
	...new Set([
		...linkHrefs(text).filter((href) => {
			const ref = parseRef(href)
			return ref && ref.kind !== 'github'
		}),
		...[...text.matchAll(ITEM_REFS)].map(([, , ref]) => ref),
	]),
]

export const appLinkRefusal = (outcome: string, links: Array<string>) =>
	`${outcome}: it links to ${links.join(', ')}, which only open in the app. Write what the link points at in words, or quote it, instead.`

// Every text a draft or an edit would publish, joined for findPersonalData.
export const publishedText = (
	parts: Array<string | Array<string> | undefined | null>
) => parts.flat().filter(Boolean).join('\n')

export const draftText = (draft: GithubDraftType) =>
	draft.type === 'issue'
		? publishedText([draft.title, draft.body, draft.labels])
		: draft.type === 'milestone'
			? publishedText([draft.title, draft.description])
			: draft.body

// What reaches the agent once the admin files its draft. When the admin
// changed the draft first, both versions go, so the agent can learn how the
// admin writes. Their note is for the agent only: it never reaches GitHub.
export function filingReport(input: {
	drafted: GithubDraftType
	filed: GithubDraftType
	result: Filed
	// owner/name, where it was filed.
	repo: string
	by: string
	note: string | null
	// The items the draft covered that filing it settled ("p#41").
	settled: Array<string>
}) {
	const { drafted, filed, result, by, note } = input
	const where =
		filed.type === 'comment'
			? result.url
			: `${input.repo}#${result.number}, ${result.url}`
	const opening = `${by} filed your ${filed.type} draft "${draftTitle(drafted)}" (${where})`
	const noted = note ? `Their note to you, in your room: ${note}` : null
	const settled = input.settled.length
		? `That settled ${input.settled.join(', ')} as filed.`
		: null
	if (JSON.stringify(drafted) === JSON.stringify(filed)) {
		return [`${opening} as you wrote it.`, settled, noted]
			.filter(Boolean)
			.join('\n\n')
	}
	return [
		`${opening}, after changing it.`,
		settled,
		noted,
		`Your draft:\n${JSON.stringify(drafted, null, 2)}`,
		`What ${by} filed:\n${JSON.stringify(filed, null, 2)}`,
		'If the changes show how they like issues written, save that with note_writing_style.',
	]
		.filter(Boolean)
		.join('\n\n')
}

// One receipt line for a direct edit, built from what the tool changed.
// `issue` is "owner/name#812": a receipt lands in the agent's own room, where
// no one project applies.
export function describeIssueEdit(
	issue: string,
	change: IssueChange,
	milestoneTitle: string | null
) {
	const parts = [
		change.title !== undefined && 'title',
		change.body !== undefined && 'body',
		change.labels !== undefined &&
			`labels to ${change.labels.join(', ') || 'none'}`,
		change.milestone !== undefined &&
			(change.milestone === null
				? 'out of its milestone'
				: `to milestone "${milestoneTitle ?? change.milestone}"`),
		change.state === 'closed' && 'closed it',
		change.state === 'open' && 'reopened it',
	].filter((part): part is string => !!part)
	return `edited ${issue}: ${parts.join('; ')}`
}

export function describeMilestoneEdit(
	repo: string,
	title: string,
	change: MilestoneChange
) {
	const parts = [
		change.title !== undefined && `title to "${change.title}"`,
		change.description !== undefined && 'description',
		change.dueOn !== undefined && `due ${change.dueOn}`,
		change.state === 'closed' && 'closed it',
		change.state === 'open' && 'reopened it',
	].filter((part): part is string => !!part)
	return `edited ${repo}'s milestone "${title}": ${parts.join('; ')}`
}
