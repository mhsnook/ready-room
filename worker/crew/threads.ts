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

// The room's `thread` table (README, "Threads"). `agent` is the agent it
// was started with, its first member (`thread_member`), if any. Each member has a
// conversation of its own in it, `thread:<root>`. A favour's asker is
// `started_by`, and is not a member.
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
// A favour closes itself after this many replies.
export const THREAD_REPLIES = 10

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
		where thread_member.agent = ${agent} and kind != 'favour'
			and closed_at is null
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
	| { ok: true; closing: boolean; wakes: 'members' | 'owner' | 'asker' | null }
	| { ok: false; status: 409; error: string }

// Who may post in a thread, whether the post closes it, and who hears it.
// In the admin's thread, the admin and its members talk, the admin's posts
// go to the members (postInThread says which), and only the admin closes it
// (closeThread). In a favour, the asker and the owner, its one member, talk:
// the asker hears every reply from the owner, the one that closes the
// favour too, and the owner hears the asker only while the favour stays
// open. Either of them closes a favour, and it closes itself at
// THREAD_REPLIES.
export function planPost(input: {
	thread: Pick<ThreadRow, 'kind' | 'started_by' | 'closed_at'>
	members: ReadonlyArray<string>
	author: string
	// Replies so far, receipts left out.
	replies: number
	close: boolean
}): PostPlan {
	const { thread, author } = input
	const member = input.members.includes(author)
	if (thread.kind !== 'favour') {
		if (!member && !isAdminAuthor(author)) {
			return refuse('You are not in that thread.')
		}
		if (thread.closed_at) return refuse('The admin closed this thread.')
		if (input.close) return refuse('Only the admin closes a thread.')
		return { ok: true, closing: false, wakes: member ? null : 'members' }
	}
	if (!member && author !== thread.started_by) {
		return refuse('That favour is between two other agents.')
	}
	if (thread.closed_at) return refuse('That favour is closed.')
	const closing = input.close || input.replies + 1 >= THREAD_REPLIES
	return {
		ok: true,
		closing,
		wakes: member ? 'asker' : closing ? null : 'owner',
	}
}

// The run's own thread, for its <crew-context>.
export function threadText(input: {
	thread: ThreadRow
	// The agent whose run it is, and everyone in the thread with it.
	agent: CrewKey
	members: ReadonlyArray<CrewKey>
	// The other agents the admin's message this turn went to.
	alsoTo: ReadonlyArray<CrewKey>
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
	unread: { since: boolean; messages: Array<CrewMessageType> }
}) {
	const { thread, root } = input
	const latest = [
		input.unread.since
			? '## This thread since your last run'
			: '## This thread, latest messages',
		timelineText(input.unread.messages) || '(nothing new)',
		...(input.alsoTo.length
			? [
					`The admin's message this turn went to ${crewNames(input.alsoTo)} too, each in a conversation of their own: answer only your part.`,
				]
			: []),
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
