import {
	threadHref,
	threadPlace,
	threadTitle,
	crewKeys,
	crewNames,
	displayName,
	GITHUB_AUTHOR,
	isCrewKey,
	isSharedPlace,
	learningTargetName,
	projectOfPlace,
	stageNames,
	ThreadBriefSchema,
	type ChecklistItemType,
	type CrewKey,
	type ThreadStageType,
	type CrewMessageType,
	type PlaceType,
	type PullRequestItemType,
	type SharedPlaceType,
	type ThreadBriefType,
} from '../../shared/crew'
import type { ThreadLists } from '../../shared/thread-lists'
import { threadItemsText, undecidedItems } from './parked'
import { stamp, timelineText, type UnreadTimeline } from './briefing'
import type { Sql } from './paintings'
import type { ThreadLife } from './thread-lifecycle'

// How a thread began: from the compose bar, from a message already in the
// room (which becomes its first), from a message in a project's room (by the
// admin, or by the agent itself with take_to_thread), or the weekly meeting
// (worker/crew/weekly-plan.ts). A favour is not a thread
// (worker/crew/favours.ts).
export type ThreadKind = 'compose' | 'message' | 'project' | 'meeting'

// The room's `thread` table (README, "Threads"). `agent` is the agent it
// was started with, its first member (`thread_member`), if any. Each member has a
// conversation of its own in it, `thread:<root>`.
export type ThreadRow = {
	root: string
	place: PlaceType
	agent: CrewKey | null
	kind: ThreadKind
	project: string | null
	source: string | null
	started_by: string
	at: string
	closed_at: string | null
	closed_by: string | null
	// The brief (ThreadBriefType). The lists are JSON.
	title: string | null
	context: string | null
	goal: string | null
	finished_when: string
	admin_todos: string
	learnings: string
	outcome: string | null
}

// Written only by the room's thread methods, from what step returns
// (worker/crew/thread-lifecycle.ts).
export type ThreadBriefColumns =
	| 'title'
	| 'context'
	| 'goal'
	| 'finished_when'
	| 'admin_todos'
	| 'learnings'
	| 'outcome'

export const briefOf = (row: ThreadRow): ThreadBriefType =>
	ThreadBriefSchema.parse({
		context: row.context,
		goal: row.goal,
		finishedWhen: JSON.parse(row.finished_when) as unknown,
		adminTodos: JSON.parse(row.admin_todos) as unknown,
		learnings: JSON.parse(row.learnings) as unknown,
		outcome: row.outcome,
	})

// The messages before a thread's start that its first run reads as "where
// you were".
export const SEED_MESSAGES = 6
// Closed threads stay in the room's list this long.
export const CLOSED_SHOWN_DAYS = 14

export function insertThread(
	sql: Sql,
	row: Omit<ThreadRow, 'closed_at' | 'closed_by' | ThreadBriefColumns>
) {
	sql`
		insert into thread (root, place, agent, kind, project, source, started_by, at)
		values (${row.root}, ${row.place}, ${row.agent}, ${row.kind}, ${row.project}, ${row.source}, ${row.started_by}, ${row.at})`
	if (row.agent) addMember(sql, row.root, row.agent, row.at)
}

// True when the agent was not in the thread before.
export const addMember = (sql: Sql, root: string, agent: CrewKey, at: string) =>
	sql`
		insert or ignore into thread_member (root, agent, at)
		values (${root}, ${agent}, ${at})
		returning agent`.length > 0

// In the order they joined, and those who joined together in roster order.
export const threadMembers = (sql: Sql, root: string): Array<CrewKey> =>
	sql<{ agent: CrewKey; at: string }>`
		select agent, at from thread_member where root = ${root}`
		.toSorted(
			(a, b) =>
				a.at.localeCompare(b.at) ||
				crewKeys.indexOf(a.agent) - crewKeys.indexOf(b.agent)
		)
		.map((row) => row.agent)

export const threadRow = (sql: Sql, root: string): ThreadRow | null =>
	sql<ThreadRow>`select * from thread where root = ${root}`[0] ?? null

export const closedSince = () =>
	new Date(Date.now() - CLOSED_SHOWN_DAYS * 86_400_000).toISOString()

// Every thread the app shows: every open one, those closed since
// `closedSince`, and the closed ones in `keep` (by root), newest first.
export const shownThreadRows = (
	sql: Sql,
	closedSince: string,
	keep: Array<string> = []
): Array<ThreadRow> =>
	sql<ThreadRow>`
		select * from thread
		where closed_at is null or closed_at >= ${closedSince}
			or root in (select value from json_each(${JSON.stringify(keep)}))
		order by at desc`

// The open threads an agent is in with the admin, newest first.
export const openThreadRows = (sql: Sql, agent: CrewKey): Array<ThreadRow> =>
	sql<ThreadRow>`
		select thread.* from thread
		join thread_member on thread_member.root = thread.root
		where thread_member.agent = ${agent} and closed_at is null
		order by thread.at desc`

// The project whose room the thread lives in. A thread of kind `project`
// lives in an agent's own room and has a project without being in its room.
export const projectRoomOf = (row: Pick<ThreadRow, 'place'>) =>
	projectOfPlace(row.place)

export function lifeOf(sql: Sql, row: ThreadRow): ThreadLife {
	const waiting = waitingWrapUp(sql, row.root)
	return {
		closedAt: row.closed_at,
		closedBy: row.closed_by,
		title: row.title,
		brief: briefOf(row),
		wrapUp: waiting && { id: waiting.id, by: waiting.by },
		lists: {
			leftovers: waiting
				? (JSON.parse(waiting.leftovers) as ThreadLists['leftovers'])
				: [],
			pullRequest: undecidedItems(sql, row.root),
		},
	}
}

// step keeps one at most.
const waitingWrapUp = (sql: Sql, root: string) =>
	sql<{ id: string; by: CrewKey; leftovers: string }>`
		select id, author as by,
			json_extract(card, '$.wrapUp.leftovers') as leftovers
		from message
		where place = ${threadPlace(root)} and answer is null
			and json_extract(card, '$.kind') = 'wrap-up'
		order by at desc limit 1`[0] ?? null

// Saves a step's result.
export function saveThread(
	sql: Sql,
	before: ThreadRow,
	life: ThreadLife
): ThreadRow {
	const saved: ThreadRow = {
		...before,
		closed_at: life.closedAt,
		closed_by: life.closedBy,
		title: life.title,
		context: life.brief.context,
		goal: life.brief.goal,
		finished_when: JSON.stringify(life.brief.finishedWhen),
		admin_todos: JSON.stringify(life.brief.adminTodos),
		learnings: JSON.stringify(life.brief.learnings),
		outcome: life.brief.outcome,
	}
	sql`
		update thread set closed_at = ${saved.closed_at}, closed_by = ${saved.closed_by},
			title = ${saved.title}, context = ${saved.context}, goal = ${saved.goal},
			finished_when = ${saved.finished_when}, admin_todos = ${saved.admin_todos},
			learnings = ${saved.learnings}, outcome = ${saved.outcome}
		where root = ${before.root}`
	return saved
}

// Every thread gets an empty brief, so each open one starts Opened, and
// an agent's to-dos can belong to a thread. Safe to run again.
export function addThreadBriefs(
	sql: Sql,
	columns: (table: string) => Set<string>
) {
	const thread = columns('thread')
	if (!thread.has('title')) sql`alter table thread add column title text`
	if (!thread.has('context')) sql`alter table thread add column context text`
	if (!thread.has('goal')) sql`alter table thread add column goal text`
	if (!thread.has('finished_when')) {
		sql`alter table thread add column finished_when text not null default '[]'`
	}
	if (!thread.has('admin_todos')) {
		sql`alter table thread add column admin_todos text not null default '[]'`
	}
	if (!thread.has('learnings')) {
		sql`alter table thread add column learnings text not null default '[]'`
	}
	if (!thread.has('outcome')) sql`alter table thread add column outcome text`
	if (!columns('todo').has('thread')) {
		sql`alter table todo add column thread text`
	}
}

// The run's own thread, for its <crew-context>.
export function threadText(input: {
	thread: ThreadRow
	stage: ThreadStageType
	// The agent whose run it is, and everyone in the thread with it.
	agent: CrewKey
	members: ReadonlyArray<CrewKey>
	root: CrewMessageType
	// The room the thread lives in, in words: "your own room", or a shared
	// room's name.
	room: string
	// The shared room's name, for a thread from before threads lived in
	// shared rooms, which quoted a message there.
	sourceRoom: string | null
	// Only on the thread's first run: the messages up to where it began.
	seed: Array<CrewMessageType> | null
	items: ReadonlyArray<PullRequestItemType>
	// The thread's messages this run has not read.
	unread: UnreadTimeline
}) {
	const { thread, root } = input
	const latest = [
		input.unread.since
			? '## This thread since your last run'
			: '## This thread, latest messages',
		timelineText(input.unread.messages, input.unread.favours) ||
			'(nothing new)',
	].join('\n\n')
	const origin =
		thread.kind === 'project'
			? ` from a message in ${input.sourceRoom ?? 'a shared room'}`
			: thread.kind === 'message'
				? ' from a message there'
				: thread.kind === 'meeting'
					? ' for the weekly meeting'
					: ''
	const opener =
		thread.started_by === input.agent
			? 'you'
			: isCrewKey(thread.started_by)
				? displayName(thread.started_by)
				: thread.started_by === GITHUB_AUTHOR
					? 'the room'
					: 'the admin'
	const others = input.members.filter((key) => key !== input.agent)
	const company = others.length
		? ` ${crewNames(others)} ${others.length === 1 ? 'is' : 'are'} in it too, each in a conversation of their own: you hear the admin's messages that are for you, as in the room, and an @mention brings another agent in.`
		: ''
	const about = thread.project
		? ` It is about the project \`${thread.project}\`; the GitHub and database tools default to it.`
		: ''
	const title = thread.title ? ` Its title is "${thread.title}".` : ''
	const sections = [
		`## This thread\n\nThis conversation is a thread in ${input.room}, which ${opener} opened${origin} on ${stamp(thread.at)}.${title}${about} It is a conversation of its own: you see only this thread here, with your memory, to-dos and charter, and not the room's timeline.${company} Its link is [this thread](${threadHref(thread.root)}).\n\nIts first message:\n${timelineText([root])}`,
	]
	sections.push(briefText(briefOf(thread), input.stage))
	const items = threadItemsText(input.items)
	if (items) sections.push(items)
	if (input.seed?.length) {
		sections.push(
			`## Where you were\n\nThe messages up to where this thread began:\n\n${timelineText(input.seed)}`
		)
	}
	sections.push(latest)
	return sections.join('\n\n')
}

const checklist = (items: ReadonlyArray<ChecklistItemType>) =>
	items.map((item) => `  - [${item.done ? 'x' : ' '}] ${item.text}`)

// What the thread is for, as its members keep it with edit_thread_brief.
export function briefText(brief: ThreadBriefType, stage: ThreadStageType) {
	const lines = [
		...(brief.context ? [`- Context: ${brief.context}`] : []),
		...(brief.goal ? [`- Goal: ${brief.goal}`] : []),
		...(brief.finishedWhen.length
			? ['- Finished when:', ...checklist(brief.finishedWhen)]
			: []),
		...(brief.adminTodos.length
			? ["- The admin's to-dos:", ...checklist(brief.adminTodos)]
			: []),
		...(brief.learnings.length
			? [
					'- Learnings, which go where each points if the admin keeps them on a wrap-up card (propose_wrap_up) when the thread closes:',
					...brief.learnings.map(
						(learning) =>
							`  - ${learning.text} (for ${learningTargetName(learning.target)}${learning.keep ? '' : ', set aside'})`
					),
				]
			: []),
	]
	const intro = `## Its brief\n\nIts stage is ${stageNames[stage]}.`
	if (!lines.length) {
		return `${intro} Its brief is empty. Once you see what the thread is for, write its context, goal and what finished looks like with edit_thread_brief.`
	}
	return `${intro} You keep its brief with edit_thread_brief, and the admin from the thread's gear:\n\n${lines.join('\n')}`
}

// The open threads in the agent's room, a line each, for its `memory`
// conversation: what each is about, not what was said in it.
export function openThreadsText(
	threads: Array<{ row: ThreadRow; root: CrewMessageType }>
) {
	if (!threads.length) return null
	return [
		'## Your threads',
		'The admin keeps these threads open with you, each in the room it lives in. Each is a conversation of its own, and what is said there stays there.',
		threads
			.map(
				({ row, root }) =>
					`- [${threadTitle(root, row.title)}](${threadHref(row.root)}), since ${stamp(row.at)}${row.project ? `, about \`${row.project}\`` : ''}`
			)
			.join('\n'),
	].join('\n\n')
}

export const sharedSource = (
	place: string | undefined
): SharedPlaceType | null => (place && isSharedPlace(place) ? place : null)
