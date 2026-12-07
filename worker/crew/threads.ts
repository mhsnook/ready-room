import { openingLines } from '../../shared/blocks'
import {
	dmThreadHref,
	displayName,
	isAdminAuthor,
	isCrewKey,
	isSharedPlace,
	roomOf,
	type CrewKey,
	type CrewMessageType,
	type PlaceType,
	type SharedPlaceType,
} from '../../shared/crew'
import { stamp, timelineText } from './briefing'
import type { Sql } from './paintings'
import { threadOfRun, type RunKey } from './runs'

// How a thread began: from the compose bar, from a message already in the
// room (which becomes its first), from a message in a project's room (by the
// admin, or by the agent itself with take_to_thread), the weekly meeting
// (worker/crew/weekly-plan.ts), or a favour one agent asked of another with
// pass_note.
export type ThreadKind =
	| 'compose'
	| 'message'
	| 'project'
	| 'meeting'
	| 'favour'

// The room's `thread` table (README, "Threads"). `agent` owns the thread:
// the thread's conversation, `thread:<root>`, is that agent's. A favour's
// asker is `started_by`.
export type ThreadRow = {
	root: string
	place: PlaceType
	agent: CrewKey
	kind: ThreadKind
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
// A favour closes itself after this many replies.
export const THREAD_REPLIES = 10

export function insertThread(
	sql: Sql,
	row: Omit<ThreadRow, 'seeded' | 'closed_at' | 'closed_by'>
) {
	sql`
		insert into thread (root, place, agent, kind, project, source, started_by, at, seeded)
		values (${row.root}, ${row.place}, ${row.agent}, ${row.kind}, ${row.project}, ${row.source}, ${row.started_by}, ${row.at}, ${row.kind === 'favour' ? 1 : 0})`
}

export const threadRow = (sql: Sql, root: string): ThreadRow | null =>
	sql<ThreadRow>`select * from thread where root = ${root}`[0] ?? null

// Whether a run is a helper's in a favour.
export function isFavourRun(sql: Sql, run: RunKey) {
	const root = threadOfRun(run)
	return root !== null && threadRow(sql, root)?.kind === 'favour'
}

// A thread's replies so far. A card the helper brings during a favour waits
// in it too, but is not a reply, and neither is a receipt.
export const replyCount = (sql: Sql, root: string) =>
	sql<{ count: number }>`
		select count(*) as count from message
		where parent = ${root} and receipt = 0 and card is null`[0].count

export const closedSince = () =>
	new Date(Date.now() - CLOSED_SHOWN_DAYS * 86_400_000).toISOString()

// The thread a shared room's message was already taken to by this agent.
export const threadFrom = (
	sql: Sql,
	agent: CrewKey,
	source: string
): ThreadRow | null =>
	sql<ThreadRow>`
		select * from thread where agent = ${agent} and source = ${source}`[0] ??
	null

// A room's threads the admin takes part in: every open one, those closed
// since `closedSince`, and the closed ones in `keep` (by root), newest first.
export const threadRows = (
	sql: Sql,
	place: PlaceType,
	closedSince: string,
	keep: Array<string> = []
): Array<ThreadRow> =>
	sql<ThreadRow>`
		select * from thread
		where place = ${place} and kind != 'favour'
			and (
				closed_at is null or closed_at >= ${closedSince}
				or root in (select value from json_each(${JSON.stringify(keep)}))
			)
		order by at desc`

// Which of these messages are the notes that asked a favour.
export const favourRoots = (sql: Sql, ids: Array<string>): Array<string> =>
	sql<{ root: string }>`
		select root from thread
		where kind = 'favour'
			and root in (select value from json_each(${JSON.stringify(ids)}))`.map(
		(row) => row.root
	)

// The open threads an agent owns with the admin, newest first.
export const openThreadRows = (sql: Sql, agent: CrewKey): Array<ThreadRow> =>
	sql<ThreadRow>`
		select * from thread
		where agent = ${agent} and kind != 'favour' and closed_at is null
		order by at desc`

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

// True the first time it is asked: the thread's first run reads where it
// began, and later runs have that in their own conversation.
export const takeSeed = (sql: Sql, root: string) =>
	sql`
		update thread set seeded = 1
		where root = ${root} and seeded = 0
		returning root`.length > 0

export const threadTitle = (root: Pick<CrewMessageType, 'body'>) =>
	openingLines(root.body, 80) || '(images)'

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

export type PostPlan =
	| { ok: true; closing: boolean; wakes: 'owner' | 'asker' | null }
	| { ok: false; status: 409; error: string }

// Who may post in a thread, whether the post closes it, and who hears it.
// In the admin's thread, the admin and the owner talk, the owner hears the
// admin, and only the admin closes it (closeThread). In a favour, the asker
// and the owner talk: the asker hears every reply from the owner, the one
// that closes the favour too, and the owner hears the asker only while the
// favour stays open. Either of them closes a favour, and it closes itself
// at THREAD_REPLIES.
export function planPost(input: {
	thread: Pick<ThreadRow, 'agent' | 'kind' | 'started_by' | 'closed_at'>
	author: string
	// Replies so far, receipts left out.
	replies: number
	close: boolean
}): PostPlan {
	const { thread, author } = input
	const owner = author === thread.agent
	if (thread.kind !== 'favour') {
		if (!owner && !isAdminAuthor(author)) {
			return refuse('That thread is not yours.')
		}
		if (thread.closed_at) return refuse('The admin closed this thread.')
		if (input.close) return refuse('Only the admin closes a thread.')
		return { ok: true, closing: false, wakes: owner ? null : 'owner' }
	}
	if (!owner && author !== thread.started_by) {
		return refuse('That favour is between two other agents.')
	}
	if (thread.closed_at) return refuse('That favour is closed.')
	const closing = input.close || input.replies + 1 >= THREAD_REPLIES
	return {
		ok: true,
		closing,
		wakes: owner ? 'asker' : closing ? null : 'owner',
	}
}

// The run's own thread, for its <crew-context>.
export function threadText(input: {
	thread: ThreadRow
	root: CrewMessageType
	// The shared room's name, for a thread started from one.
	sourceRoom: string | null
	// Only on the thread's first run: the messages up to where it began.
	seed: Array<CrewMessageType> | null
	// The thread's messages this run has not read.
	unread: { since: boolean; messages: Array<CrewMessageType> }
}) {
	const { thread, root } = input
	const latest = [
		input.unread.since
			? '## This thread since your last run'
			: '## This thread, latest messages',
		timelineText(input.unread.messages) || '(nothing new)',
	].join('\n\n')
	if (thread.kind === 'favour') {
		const asker = isCrewKey(thread.started_by)
			? displayName(thread.started_by)
			: 'Another agent'
		return [
			`## This favour\n\n${asker} asked you for a favour with a note on ${stamp(thread.at)}. You have not seen where they asked it, only the note, which says what you need to know, and the replies. Answer with reply_in_thread, as briefly as the favour allows, and set close when it is done. This conversation ends with the favour: save what lasts with remember.\n\nThe note:\n${timelineText([root])}`,
			latest,
		].join('\n\n')
	}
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
	const room = roomOf(thread.agent)
	const sections = [
		`## This thread\n\nThis conversation is a thread in your own room, which the admin opened${origin} on ${stamp(thread.at)}.${about} It is a conversation of its own: you see only this thread here, with your memory, to-dos and charter, and not your room's timeline. Its link is [this thread](${dmThreadHref(room, thread.root)}).\n\nIts first message:\n${timelineText([root])}`,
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
		'The admin keeps these threads open with you in your own room. Each is a conversation of its own, and what is said there stays there.',
		threads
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
