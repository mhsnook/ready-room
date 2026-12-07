import { useEffect, useState } from 'react'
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
	replyCount: number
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

export function threadRows(
	rooms: ReadonlyArray<readonly [RoomKey, RoomThreadType]>,
	myAuthor: string
): Array<ThreadRow> {
	return rooms
		.flatMap(([room, data]) => roomRows(room, data, myAuthor))
		.toSorted(byLatest)
}

export const byLatest = (a: ThreadRow, b: ThreadRow) =>
	b.lastAt.localeCompare(a.lastAt)

// The threads in an agent's room, without the side-threads in it.
export const threadsInRoom = (
	room: RoomKey,
	data: RoomThreadType,
	myAuthor: string
) => roomRows(room, data, myAuthor).filter((row) => row.kind === 'thread')

// Keyed by the cached snapshot, so a socket event rebuilds only its room's
// rows.
const rowsBySnapshot = new WeakMap<
	RoomThreadType,
	{ myAuthor: string; rows: Array<ThreadRow> }
>()

function roomRows(room: RoomKey, data: RoomThreadType, myAuthor: string) {
	const cached = rowsBySnapshot.get(data)
	if (cached?.myAuthor === myAuthor) return cached.rows
	const roots = new Set(data.threads.map((thread) => thread.root.id))
	const rows: Array<ThreadRow> = []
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
			...written(thread.root, replies),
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
			...written(root, replies),
			// The room's snapshot does not say when the admin last read a
			// side-thread.
			unread: 0,
			waiting: threadCardsWaiting(replies),
			closedAt: root.thread.closedAt,
		})
	}
	rowsBySnapshot.set(data, { myAuthor, rows })
	return rows
}

// A receipt is the room's line, so it is not a reply and does not keep a
// thread from going quiet.
function written(root: CrewMessageType, replies: Array<CrewMessageType>) {
	const said = replies.filter((reply) => !reply.receipt)
	return { replyCount: said.length, lastAt: (said.at(-1) ?? root).at }
}

export const DAY = 86_400_000

// A thread nobody has written in for this many days is quiet, and Open
// threads offers to close it.
const QUIET_DAYS = 3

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

// The threads closed this week, latest first.
export const closedRows = (rows: Array<ThreadRow>, now: number) =>
	rows
		.filter((row) => closedThisWeek(row, now))
		.toSorted((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))

// Quiet days and the week's start move with the clock, not with the data.
export function useMinuteClock() {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		const tick = setInterval(() => setNow(Date.now()), 60_000)
		return () => clearInterval(tick)
	}, [])
	return now
}

export const threadFilters = ['waiting', 'quiet'] as const
export type ThreadFilter = (typeof threadFilters)[number]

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

// What a filter lists: open threads, and under Waiting on you also a closed
// thread whose card still waits, as the sidebar's amber dot counts it.
export const listedUnder = (
	row: ThreadRow,
	filter: ThreadFilter | undefined,
	now: number
) =>
	(!row.closedAt || (filter === 'waiting' && row.waiting > 0)) &&
	matchesFilter(row, filter, now)

// Every room's threads, from the snapshots the room pages use, so the
// socket that keeps those current keeps this current too.
export function useThreadRows(myAuthor: string) {
	return useQueries({
		queries: roomKeys.map((room) => threadQuery(room)),
		combine: (results) =>
			threadRows(
				results.flatMap((result, index) =>
					result.data ? [[roomKeys[index], result.data] as const] : []
				),
				myAuthor
			),
	})
}

// For the sidebar: threads with something new, and open threads. A room
// counts its own threads, as its Threads button does, without side-threads.
export function threadCounts(rows: Array<ThreadRow>) {
	const open = rows.filter((row) => !row.closedAt)
	const byRoom = new Map<RoomKey, number>()
	for (const row of open) {
		if (row.kind === 'thread') {
			byRoom.set(row.room, (byRoom.get(row.room) ?? 0) + 1)
		}
	}
	return {
		open: open.length,
		unread: open.filter((row) => row.unread > 0).length,
		byRoom,
	}
}
