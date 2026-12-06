import { openingLines } from '../../shared/blocks'
import {
	dmThreadHref,
	isSharedPlace,
	projectOfPlace,
	roomOf,
	type CrewKey,
	type CrewMessageType,
	type SharedPlaceType,
} from '../../shared/crew'
import { stamp, timelineText } from './briefing'
import type { Sql } from './paintings'

// How a thread began: from the compose bar, from a message already in the
// agent's room (which becomes its first), from a message in a project's room
// (by the admin, or by the agent itself with take_to_thread), or the weekly
// meeting (worker/crew/weekly-plan.ts).
export type DmThreadKind = 'compose' | 'message' | 'project' | 'meeting'

// The room's `dm_thread` table (README, "Threads in an agent's room").
export type DmThreadRow = {
	root: string
	agent: CrewKey
	kind: DmThreadKind
	project: string | null
	source: string | null
	started_by: string
	at: string
	seeded: number
	closed_at: string | null
	closed_by: string | null
}

// The messages before a thread's start that its first run reads as "where
// you were".
export const SEED_MESSAGES = 6
// Closed threads stay in the room's list this long.
export const CLOSED_SHOWN_DAYS = 14

export function insertDmThread(
	sql: Sql,
	row: Omit<DmThreadRow, 'seeded' | 'closed_at' | 'closed_by'>
) {
	sql`
		insert into dm_thread (root, agent, kind, project, source, started_by, at)
		values (${row.root}, ${row.agent}, ${row.kind}, ${row.project}, ${row.source}, ${row.started_by}, ${row.at})`
}

export const dmThreadRow = (sql: Sql, root: string): DmThreadRow | null =>
	sql<DmThreadRow>`select * from dm_thread where root = ${root}`[0] ?? null

// The thread a project's message was already taken to, if any.
export const dmThreadFrom = (
	sql: Sql,
	agent: CrewKey,
	source: string
): DmThreadRow | null =>
	sql<DmThreadRow>`
		select * from dm_thread where agent = ${agent} and source = ${source}`[0] ??
	null

// An agent's threads: every open one, those closed since `closedSince`, and
// the closed ones in `keep` (by root), newest first.
export const dmThreadRows = (
	sql: Sql,
	agent: CrewKey,
	closedSince: string,
	keep: Array<string> = []
): Array<DmThreadRow> =>
	sql<DmThreadRow>`
		select * from dm_thread
		where agent = ${agent}
			and (
				closed_at is null or closed_at >= ${closedSince}
				or root in (select value from json_each(${JSON.stringify(keep)}))
			)
		order by at desc`

// True when this call closed it.
export const closeDmThread = (sql: Sql, root: string, by: string, at: string) =>
	sql`
		update dm_thread set closed_at = ${at}, closed_by = ${by}
		where root = ${root} and closed_at is null
		returning root`.length > 0

// True the first time it is asked: the thread's first run reads where it
// began, and later runs have that in their own conversation.
export const takeSeed = (sql: Sql, root: string) =>
	sql`
		update dm_thread set seeded = 1
		where root = ${root} and seeded = 0
		returning root`.length > 0

export const threadTitle = (root: Pick<CrewMessageType, 'body'>) =>
	openingLines(root.body, 80) || '(images)'

// The run's own thread, for its <crew-context>.
export function dmThreadText(input: {
	thread: DmThreadRow
	root: CrewMessageType
	// The shared room's name, for a thread started from one.
	sourceRoom: string | null
	// Only on the thread's first run: the messages up to where it began.
	seed: Array<CrewMessageType> | null
	// The thread's messages this run has not read.
	unread: { since: boolean; messages: Array<CrewMessageType> }
}) {
	const { thread, root } = input
	const origin =
		thread.kind === 'project'
			? ` from a message in ${input.sourceRoom ?? 'a shared room'}`
			: thread.kind === 'message'
				? ' from a message in your own room'
				: thread.kind === 'meeting'
					? ' for the weekly meeting'
					: ''
	const about = thread.project
		? ` It is about the project \`${thread.project}\`; the GitHub and database tools default to it.`
		: ''
	const sections = [
		`## This thread\n\nThis conversation is a thread in your own room, which the admin opened${origin} on ${stamp(thread.at)}.${about} It is a conversation of its own: you see only this thread here, with your memory, to-dos and charter, and not your room's timeline. Its link is [this thread](${dmThreadHref(roomOf(thread.agent), thread.root)}).\n\nIts first message:\n${timelineText([root])}`,
	]
	if (input.seed?.length) {
		sections.push(
			`## Where you were\n\nThe messages up to where this thread began:\n\n${timelineText(input.seed)}`
		)
	}
	sections.push(
		[
			input.unread.since
				? '## This thread since your last run'
				: '## This thread, latest messages',
			timelineText(input.unread.messages) || '(nothing new)',
		].join('\n\n')
	)
	return sections.join('\n\n')
}

// The open threads in the agent's room, a line each, for its `memory`
// conversation: what each is about, not what was said in it.
export function openThreadsText(
	threads: Array<{ row: DmThreadRow; root: CrewMessageType }>
) {
	const open = threads.filter((one) => !one.row.closed_at)
	if (!open.length) return null
	return [
		'## Your threads',
		'The admin keeps these threads open with you in your own room. Each is a conversation of its own, and what is said there stays there.',
		open
			.map(
				({ row, root }) =>
					`- [${threadTitle(root)}](${dmThreadHref(roomOf(row.agent), row.root)}), since ${stamp(row.at)}${row.project ? `, about \`${row.project}\`` : ''}`
			)
			.join('\n'),
	].join('\n\n')
}

export const sharedSource = (
	place: string | undefined
): SharedPlaceType | null => (place && isSharedPlace(place) ? place : null)

export const projectOfSource = (place: SharedPlaceType | null) =>
	place ? projectOfPlace(place) : null
