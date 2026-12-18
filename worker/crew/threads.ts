import { openingLines } from '../../shared/blocks'
import {
	threadHref,
	crewKeys,
	crewNames,
	displayName,
	isAdminAuthor,
	isCrewKey,
	isSharedPlace,
	type CrewKey,
	type CrewMessageType,
	type PlaceType,
	type SharedPlaceType,
} from '../../shared/crew'
import { stamp, timelineText, type UnreadTimeline } from './briefing'
import type { Sql } from './paintings'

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
}

// The messages before a thread's start that its first run reads as "where
// you were".
export const SEED_MESSAGES = 6
// Closed threads stay in the room's list this long.
export const CLOSED_SHOWN_DAYS = 14

export function insertThread(
	sql: Sql,
	row: Omit<ThreadRow, 'closed_at' | 'closed_by'>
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

// True when this call closed it.
export const closeThreadRow = (
	sql: Sql,
	root: string,
	by: string,
	at: string
) =>
	sql`
		update thread set closed_at = ${at}, closed_by = ${by}
		where root = ${root} and closed_at is null
		returning root`.length > 0

export const threadTitle = (root: Pick<CrewMessageType, 'body'>) =>
	openingLines(root.body, 80) || '(images)'

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

export type PostPlan =
	| { ok: true; wakesMembers: boolean }
	| { ok: false; status: 409; error: string }

// Who may post in a thread, and who hears it. The admin and its members
// talk, the admin's posts go to the members (postInThread says which), and
// only the admin closes it (closeThread).
export function planPost(input: {
	thread: Pick<ThreadRow, 'closed_at'>
	members: ReadonlyArray<string>
	author: string
}): PostPlan {
	const member = input.members.includes(input.author)
	if (!member && !isAdminAuthor(input.author)) {
		return refuse('You are not in that thread.')
	}
	if (input.thread.closed_at) return refuse('The admin closed this thread.')
	return { ok: true, wakesMembers: !member }
}

// The run's own thread, for its <crew-context>.
export function threadText(input: {
	thread: ThreadRow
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
				: 'the admin'
	const others = input.members.filter((key) => key !== input.agent)
	const company = others.length
		? ` ${crewNames(others)} ${others.length === 1 ? 'is' : 'are'} in it too, each in a conversation of their own: you hear the admin's messages that are for you, as in the room, and an @mention brings another agent in.`
		: ''
	const about = thread.project
		? ` It is about the project \`${thread.project}\`; the GitHub and database tools default to it.`
		: ''
	const sections = [
		`## This thread\n\nThis conversation is a thread in ${input.room}, which ${opener} opened${origin} on ${stamp(thread.at)}.${about} It is a conversation of its own: you see only this thread here, with your memory, to-dos and charter, and not the room's timeline.${company} Its link is [this thread](${threadHref(thread.root)}).\n\nIts first message:\n${timelineText([root])}`,
	]
	if (input.seed?.length) {
		sections.push(
			`## Where you were\n\nThe messages up to where this thread began:\n\n${timelineText(input.seed)}`
		)
	}
	sections.push(latest)
	return sections.join('\n\n')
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
					`- [${threadTitle(root)}](${threadHref(row.root)}), since ${stamp(row.at)}${row.project ? `, about \`${row.project}\`` : ''}`
			)
			.join('\n'),
	].join('\n\n')
}

export const sharedSource = (
	place: string | undefined
): SharedPlaceType | null => (place && isSharedPlace(place) ? place : null)
