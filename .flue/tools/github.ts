import { defineTool, type ToolStep } from '@flue/runtime'
import { env } from 'cloudflare:workers'
import * as v from 'valibot'
import {
	GITHUB_LIMITS,
	RepoSchema,
	type CrewKey,
	type GithubDraftType,
	type GithubRepoType,
	usernameWordsNote,
} from '../../shared/crew'
import { peopleOf } from '../../worker/data'
import {
	appLinkRefusal,
	appLinksIn,
	describeIssueEdit,
	describeMilestoneEdit,
	draftText,
	DRAFTS_PER_RUN,
	EDITS_PER_RUN,
	findPersonalData,
	githubConfigured,
	githubFor,
	namedWords,
	personalDataRefusal,
	publishedText,
	type PeopleIndex,
} from '../../worker/crew/github'
import type { RunKey } from '../../worker/crew/runs'
import { roomFor } from '../crew'
import { assertBlocks, brought, cardsHere, Text } from './posting'
import { itemIds, ItemRefs } from './rituals'

const IssueNumber = v.pipe(v.number(), v.integer(), v.minValue(1))
const Labels = v.pipe(
	v.array(v.pipe(Text, v.maxLength(GITHUB_LIMITS.label))),
	v.maxLength(GITHUB_LIMITS.labels)
)
const Day = v.pipe(v.string(), v.isoDate())
const Title = v.pipe(Text, v.maxLength(GITHUB_LIMITS.title))
const Body = v.pipe(Text, v.maxLength(GITHUB_LIMITS.body))
const Description = v.pipe(Text, v.maxLength(GITHUB_LIMITS.description))

// Every GitHub tool takes these, to say which repository it means.
const Where = {
	project: v.optional(v.pipe(v.string(), v.maxLength(40))),
	repo: v.optional(
		v.pipe(
			v.string(),
			v.check(
				(repo) => RepoSchema.safeParse(repo).success,
				'A repository is owner/name'
			)
		)
	),
}
const WHERE =
	" `project` is a project's key; leave it out to use the project of the shared room you were woken in, or the only project with a repository. `repo` (owner/name) picks one of a project's repositories, and is needed when it has several."

// The GitHub tools, for the crew members in `githubAccess`. "write" drafts
// cards for anything new, and edits epics, issues and milestones directly;
// "read" only reads. None exist until the GitHub App's secrets are set.
// `messageId` is the message that woke the run: a call that names no
// project works on the project whose room it was written in.
export function githubTools(
	agent: CrewKey,
	access: 'read' | 'write',
	run: RunKey,
	messageId: string | null
) {
	if (!githubConfigured(env)) return []
	const target = targetFor(messageId, run)
	const read = readTools(target)
	return access === 'write'
		? [...read, ...writeTools(agent, run, target)]
		: read
}

type Target = ReturnType<typeof targetFor>

// An agent module cannot wait on the room, so the tools are defined before
// the projects are known. Each call asks the room which repository it means.
function targetFor(messageId: string | null, run: RunKey) {
	return async (input: { project?: string; repo?: string }) => {
		const found = await (await roomFor()).githubTarget(input, messageId, run)
		if (!found.ok) throw new Error(found.error)
		const github = githubFor(env, found.at.repo)
		if (!github) throw new Error('GitHub is not connected.')
		return { at: found.at, github }
	}
}

function readTools(target: Target) {
	const readIssue = defineTool({
		name: 'read_issue',
		description:
			"Read one issue or pull request on a project's repository: its title, state, labels, milestone, body and latest comments." +
			WHERE,
		input: v.object({ number: IssueNumber, ...Where }),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			const { at, github } = await target(data)
			return { output: { ...at, ...(await github.readIssue(data.number)) } }
		},
	})

	const listMilestones = defineTool({
		name: 'list_milestones',
		description:
			"List the milestones on a project's repository, with their descriptions, due dates and how many of their issues are open and closed." +
			WHERE,
		input: v.object({
			state: v.optional(v.picklist(['open', 'all']), 'open'),
			...Where,
		}),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			const { at, github } = await target(data)
			return {
				output: { ...at, milestones: await github.milestones(data.state) },
			}
		},
	})

	const listEpics = defineTool({
		name: 'list_epics',
		description:
			'List the open epics on a project\'s repository: the issues labelled "epic", with their milestones and how far each checklist is ticked (`checklist`: done of total). Read one with read_issue for its steps.' +
			WHERE,
		input: v.object({ ...Where }),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			const { at, github } = await target(data)
			return {
				output: { ...at, epics: await github.epics() },
			}
		},
	})

	const githubChanges = defineTool({
		name: 'github_changes_since',
		description:
			"List every issue and pull request on a project's repository updated since a time, newest first, including closed ones and merged pull requests." +
			WHERE,
		input: v.object({
			since: v.pipe(v.string(), v.isoTimestamp()),
			...Where,
		}),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			const { at, github } = await target(data)
			return {
				output: { ...at, items: await github.issues({ since: data.since }) },
			}
		},
	})

	return [readIssue, listMilestones, listEpics, githubChanges]
}

function writeTools(agent: CrewKey, run: RunKey, target: Target) {
	// Every username and user id, loaded once and only when needed.
	let people: Promise<{ index: PeopleIndex; names: Set<string> }> | null = null

	// Throwing hands the reason to the model, which rewrites the text and
	// calls the tool again. Returns the usernames the text holds only as
	// ordinary words.
	async function assertNoPersonalData(text: string, outcome: string) {
		if (!text) return []
		people ??= roomFor()
			.then(async (room) => {
				const { readers, names } = await room.peopleCheck()
				return { index: await peopleOf(env, readers), names: namedWords(names) }
			})
			.catch((error: unknown) => {
				people = null
				throw error
			})
		const { index, names } = await people
		const found = await findPersonalData(text, index, names)
		if (found.refused !== null)
			throw new Error(personalDataRefusal(outcome, found.refused))
		return found.plain
	}

	function assertNoAppLinks(text: string, outcome: string) {
		const links = appLinksIn(text)
		if (links.length) throw new Error(appLinkRefusal(outcome, links))
	}

	async function draft(
		step: ToolStep,
		input: {
			draft: GithubDraftType
			repo: GithubRepoType
			why: string
			covers?: ReadonlyArray<string>
		}
	) {
		const { drafts } = await (await roomFor()).githubWritesThisRun(agent, run)
		if (drafts >= DRAFTS_PER_RUN) {
			throw new Error(
				`You have drafted ${DRAFTS_PER_RUN} GitHub cards this run, the most one run may. Draft the rest on your next run.`
			)
		}
		assertBlocks(input.why)
		await assertNoPersonalData(input.why, 'Nothing was drafted')
		const text = draftText(input.draft)
		assertNoAppLinks(text, 'Nothing was drafted')
		const usernameWords = await assertNoPersonalData(
			text,
			'Nothing was drafted'
		)
		const messageId = brought(
			await step.do('draft', async () =>
				(await roomFor()).draftForGithub({
					author: agent,
					run,
					...input,
					covers: itemIds(input.covers ?? []),
					usernameWords,
				})
			)
		)
		return {
			output: {
				messageId,
				...input.repo,
				note: `The draft is a card ${cardsHere(run)}. Nothing is on GitHub until the admin files it.`,
			},
		}
	}

	// A direct edit: counted, checked for personal data, made, and listed in
	// the run's receipt.
	async function applyEdit<T>(
		step: ToolStep,
		input: {
			published: Array<string | Array<string> | undefined>
			edit: () => Promise<T>
			receipt: (result: T) => string
		}
	) {
		const { edits } = await (await roomFor()).githubWritesThisRun(agent, run)
		if (edits >= EDITS_PER_RUN) {
			throw new Error(
				`You have made ${EDITS_PER_RUN} GitHub edits this run, the most one run may. Make the rest on your next run.`
			)
		}
		const text = publishedText(input.published)
		assertNoAppLinks(text, 'Nothing was changed')
		const usernameWords = await assertNoPersonalData(
			text,
			'Nothing was changed'
		)
		const result = await step.do('edit', input.edit)
		const receipt = usernameWords.length
			? `${input.receipt(result)} (${usernameWordsNote(usernameWords)})`
			: input.receipt(result)
		await step.do('receipt', async () => {
			await (await roomFor()).workspaceEdited(agent, receipt, run)
			return true
		})
		return { output: result }
	}

	const Why = v.pipe(Text, v.maxLength(1000))
	const COVERS =
		' `covers` lists the items a closed pull request left that the draft holds, such as ["p#41"]: the card names them, and filing it settles each as filed. Describe the work in the body in words, since only this app reads "p#41".'

	const draftIssue = defineTool({
		name: 'draft_issue',
		description:
			'Draft a new issue on a project\'s repository, usually an epic: label it "epic", give it a checklist of PR-sized steps, and put it in a milestone. The admin gets a card ' +
			cardsHere(run) +
			'; they can edit the draft, then file it, and you hear back with the issue number. `why` is one or two sentences for the admin, shown on the card.' +
			COVERS +
			WHERE,
		input: v.object({
			title: Title,
			body: Body,
			labels: v.optional(Labels, []),
			milestone: v.optional(IssueNumber),
			covers: v.optional(ItemRefs),
			why: Why,
			...Where,
		}),
		durable: true,
		async run({ data, step }) {
			const { at, github } = await target(data)
			const milestone = data.milestone
				? await github.milestone(data.milestone)
				: null
			if (data.milestone && !milestone) {
				throw new Error(
					`${at.repo} has no milestone ${data.milestone}. Check list_milestones, or draft the milestone first.`
				)
			}
			return await draft(step, {
				repo: at,
				draft: {
					type: 'issue',
					title: data.title,
					body: data.body,
					labels: data.labels,
					milestone: milestone?.number ?? null,
					milestoneTitle: milestone?.title ?? null,
				},
				covers: data.covers,
				why: data.why,
			})
		},
	})

	const draftMilestone = defineTool({
		name: 'draft_milestone',
		description:
			"Draft a new milestone on a project's repository. The admin gets a card " +
			cardsHere(run) +
			', can edit it, and files it; you hear back with its number. `dueOn` is YYYY-MM-DD.' +
			WHERE,
		input: v.object({
			title: Title,
			description: Description,
			dueOn: v.optional(Day),
			why: Why,
			...Where,
		}),
		durable: true,
		async run({ data, step }) {
			const { at } = await target(data)
			return await draft(step, {
				repo: at,
				draft: {
					type: 'milestone',
					title: data.title,
					description: data.description,
					dueOn: data.dueOn ?? null,
				},
				why: data.why,
			})
		},
	})

	const draftComment = defineTool({
		name: 'draft_comment',
		description:
			"Draft a comment on an issue or pull request on a project's repository. The admin gets a card " +
			cardsHere(run) +
			', can edit it, and files it.' +
			COVERS +
			WHERE,
		input: v.object({
			issue: IssueNumber,
			body: Body,
			covers: v.optional(ItemRefs),
			why: Why,
			...Where,
		}),
		durable: true,
		async run({ data, step }) {
			const { at } = await target(data)
			return await draft(step, {
				repo: at,
				draft: { type: 'comment', issue: data.issue, body: data.body },
				covers: data.covers,
				why: data.why,
			})
		},
	})

	const editIssue = defineTool({
		name: 'edit_issue',
		description:
			"Change an issue on a project's repository directly: its title, its whole body (such as an epic with a checklist item ticked), its labels (the full list), its milestone (null takes it out), or its state. Read it first with read_issue, so you edit the current text. The room lists the change in your run receipt." +
			WHERE,
		input: v.object({
			number: IssueNumber,
			title: v.optional(Title),
			body: v.optional(Body),
			labels: v.optional(Labels),
			milestone: v.optional(v.nullable(IssueNumber)),
			state: v.optional(v.picklist(['open', 'closed'])),
			...Where,
		}),
		durable: true,
		async run({ data, step }) {
			const { number, project, repo, ...change } = data
			if (!Object.keys(change).length) throw new Error('Nothing to change.')
			const { at, github } = await target({ project, repo })
			return await applyEdit(step, {
				published: [change.title, change.body, change.labels],
				edit: () => github.editIssue(number, change),
				receipt: (issue) =>
					describeIssueEdit(
						`${at.repo}#${number}`,
						change,
						issue.milestone?.title ?? null
					),
			})
		},
	})

	const editMilestone = defineTool({
		name: 'edit_milestone',
		description:
			"Change a milestone on a project's repository directly: its title, description, due date (YYYY-MM-DD) or state. The room lists the change in your run receipt." +
			WHERE,
		input: v.object({
			number: IssueNumber,
			title: v.optional(Title),
			description: v.optional(Description),
			dueOn: v.optional(Day),
			state: v.optional(v.picklist(['open', 'closed'])),
			...Where,
		}),
		durable: true,
		async run({ data, step }) {
			const { number, project, repo, ...change } = data
			if (!Object.keys(change).length) throw new Error('Nothing to change.')
			const { at, github } = await target({ project, repo })
			return await applyEdit(step, {
				published: [change.title, change.description],
				edit: () => github.editMilestone(number, change),
				receipt: (milestone) =>
					describeMilestoneEdit(at.repo, milestone.title, change),
			})
		},
	})

	const noteStyle = defineTool({
		name: 'note_writing_style',
		description:
			'Save how the admin likes GitHub issues written, such as "Checklist items start with a verb" or "No headings in a short brief". Learn it from the changes they make to your drafts before filing. Check these memories before you draft.',
		input: v.object({ text: v.pipe(Text, v.maxLength(300)) }),
		async run({ data }) {
			const id = await (
				await roomFor()
			).remember(agent, data.text, { kind: 'style', domain: null }, run)
			return { output: { id } }
		},
	})

	return [
		draftIssue,
		draftMilestone,
		draftComment,
		editIssue,
		editMilestone,
		noteStyle,
	]
}
