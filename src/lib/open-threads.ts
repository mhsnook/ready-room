import { useQueries } from '@tanstack/react-query'
import { openingLines } from '../../shared/blocks'
import {
	crew,
	isCrewKey,
	roomKeys,
	type CrewKey,
	type CrewMessageType,
	type DmThreadType,
	type RoomKey,
	type RoomThreadType,
} from '../../shared/crew'
import { threadCardsWaiting, threadQuery, threadUnread } from './crew'

// A thread as Open threads lists it: a thread in an agent's room, or a
// side-thread an agent opened in its own room to ask another for a favour.
export type ThreadRow = {
	root: CrewMessageType
	// The room it lives in.
	room: RoomKey
	// The agent the thread is with, or the one who asked for the favour.
	owner: CrewKey
	project: string | null
	replies: Array<CrewMessageType>
	lastAt: string
	unread: number
	waiting: number
	closedAt: string | null
} & (
	| { kind: 'thread'; thread: DmThreadType }
	| { kind: 'side-thread'; helper: CrewKey }
)

export const threadTitle = (root: CrewMessageType) =>
	openingLines(root.body, 80) || 'Images'

export const roomLabel = (room: RoomKey) => `${crew[room].name}'s room`

// The side-thread's seenAt is not in the room's snapshot, so a side-thread
// counts nothing as unread.
export function threadRows(
	rooms: Array<[RoomKey, RoomThreadType]>,
	myAuthor: string
): Array<ThreadRow> {
	const rows: Array<ThreadRow> = []
	for (const [room, data] of rooms) {
		const roots = new Set(data.threads.map((thread) => thread.root.id))
		for (const thread of data.threads) {
			const replies = data.replies[thread.root.id] ?? []
			rows.push({
				kind: 'thread',
				thread,
				root: thread.root,
				room,
				owner: thread.agent,
				project: thread.project,
				replies,
				lastAt: lastWritten(thread.root, replies),
				unread: threadUnread(thread, replies, myAuthor),
				waiting: threadCardsWaiting(replies),
				closedAt: thread.closedAt,
			})
		}
		for (const root of data.messages) {
			if (!root.thread || roots.has(root.id)) continue
			const replies = data.replies[root.id] ?? []
			rows.push({
				kind: 'side-thread',
				helper: root.thread.with,
				root,
				room,
				owner: isCrewKey(root.author) ? root.author : room,
				project: null,
				replies,
				lastAt: lastWritten(root, replies),
				unread: 0,
				waiting: threadCardsWaiting(replies),
				closedAt: root.thread.closedAt,
			})
		}
	}
	return rows.toSorted((a, b) => b.lastAt.localeCompare(a.lastAt))
}

// A receipt is the room's line, so it neither counts as unread nor keeps a
// thread from going quiet.
const lastWritten = (root: CrewMessageType, replies: Array<CrewMessageType>) =>
	(replies.findLast((reply) => !reply.receipt) ?? root).at

const DAY = 86_400_000

// A thread nobody has written in for this many days is quiet, and Open
// threads offers to close it.
export const QUIET_DAYS = 3

export const quietDays = (row: ThreadRow, now: number) =>
	Math.floor((now - Date.parse(row.lastAt)) / DAY)

export const isQuiet = (row: ThreadRow, now: number) =>
	quietDays(row, now) >= QUIET_DAYS

// Monday at midnight, in the viewer's time zone.
export function startOfWeek(now: number) {
	const day = new Date(now)
	const sinceMonday = (day.getDay() + 6) % 7
	return new Date(
		day.getFullYear(),
		day.getMonth(),
		day.getDate() - sinceMonday
	).getTime()
}

export const closedThisWeek = (row: ThreadRow, now: number) =>
	!!row.closedAt && Date.parse(row.closedAt) >= startOfWeek(now)

export type ThreadFilter = 'waiting' | 'quiet'

export const matchesFilter = (
	row: ThreadRow,
	filter: ThreadFilter | undefined,
	now: number
) =>
	filter === 'waiting'
		? row.waiting > 0
		: filter === 'quiet'
			? isQuiet(row, now)
			: true

// Every room's threads, from the snapshots the room pages use, so the
// socket that keeps those current keeps this current too. Null until every
// room has loaded.
export function useThreadRows(myAuthor: string) {
	return useQueries({
		queries: roomKeys.map((room) => threadQuery(room)),
		combine: (results) =>
			results.every((result) => result.data)
				? threadRows(
						results.map((result, index) => [
							roomKeys[index],
							result.data as RoomThreadType,
						]),
						myAuthor
					)
				: null,
	})
}

// For the sidebar: threads with something new, and open threads by room.
export function threadCounts(rows: Array<ThreadRow>) {
	const open = rows.filter((row) => !row.closedAt)
	const byRoom = new Map<RoomKey, number>()
	for (const row of open) byRoom.set(row.room, (byRoom.get(row.room) ?? 0) + 1)
	return {
		open: open.length,
		unread: open.filter((row) => row.unread > 0).length,
		byRoom,
	}
}
