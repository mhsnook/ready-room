import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { openingLines } from '../../shared/blocks'
import { plural } from '../../shared/standards'
import {
	crew,
	isCrewKey,
	isFavour,
	roomOfPlace,
	type CrewKey,
	type CrewMessageType,
	type RoomKey,
	type ThreadsType,
	type ThreadType,
} from '../../shared/crew'
import { threadCardsWaiting, threadsQuery, threadUnread } from './crew'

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
	| { kind: 'thread'; thread: ThreadType }
	| { kind: 'side-thread'; helper: CrewKey }
)

export type RoomThreadRow = Extract<ThreadRow, { kind: 'thread' }>

export const threadTitle = (root: CrewMessageType) =>
	openingLines(root.body, 80) || 'Images'

export const roomLabel = (room: RoomKey) => `${crew[room].name}'s room`

// Keyed by the cached list, so rows are built once for each change to it.
const rowsByList = new WeakMap<
	ThreadsType,
	{ myAuthor: string; rows: Array<ThreadRow> }
>()

export function threadRows(data: ThreadsType, myAuthor: string) {
	const cached = rowsByList.get(data)
	if (cached?.myAuthor === myAuthor) return cached.rows
	const rows = data.threads
		.flatMap((thread) => {
			const row = toRow(thread, data.replies[thread.root.id] ?? [], myAuthor)
			return row ? [row] : []
		})
		.toSorted(byLatest)
	rowsByList.set(data, { myAuthor, rows })
	return rows
}

export const byLatest = (a: ThreadRow, b: ThreadRow) =>
	b.lastAt.localeCompare(a.lastAt)

// The threads in an agent's room, without the favours asked there.
export const threadsInRoom = (
	room: RoomKey,
	data: ThreadsType,
	myAuthor: string
) =>
	threadRows(data, myAuthor).filter(
		(row): row is RoomThreadRow => row.room === room && row.kind === 'thread'
	)

function toRow(
	thread: ThreadType,
	replies: Array<CrewMessageType>,
	myAuthor: string
): ThreadRow | null {
	const room = roomOfPlace(thread.place)
	if (!room) return null
	const common = {
		root: thread.root,
		room,
		project: thread.project,
		replies,
		...written(thread.root, replies),
		unread: threadUnread(thread, replies, myAuthor),
		waiting: threadCardsWaiting(replies),
		closedAt: thread.closedAt,
	}
	return isFavour(thread)
		? {
				...common,
				kind: 'side-thread',
				helper: thread.agent,
				owner: isCrewKey(thread.startedBy) ? thread.startedBy : room,
			}
		: { ...common, kind: 'thread', thread, owner: thread.agent }
}

// A receipt is the room's line, so it is not a reply and does not keep a
// thread from going quiet.
function written(root: CrewMessageType, replies: Array<CrewMessageType>) {
	const said = replies.filter((reply) => !reply.receipt)
	return { replyCount: said.length, lastAt: (said.at(-1) ?? root).at }
}

const DAY = 86_400_000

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

// Open, or closed with a card that still waits on the admin, which the
// sidebar's amber dot still counts.
export const stillOpen = (row: ThreadRow) => !row.closedAt || row.waiting > 0

// What a filter lists: open threads, and under Waiting on you also those
// still open for a card.
export const listedUnder = (
	row: ThreadRow,
	filter: ThreadFilter | undefined,
	now: number
) =>
	(filter === 'waiting' ? stillOpen(row) : !row.closedAt) &&
	matchesFilter(row, filter, now)

export const cardsWaitingText = (count: number) =>
	plural(count, 'card waiting', 'cards waiting')

// Every room's threads, from the one list the live socket keeps current.
export function useThreadRows(myAuthor: string) {
	const { data } = useQuery(threadsQuery())
	return data ? threadRows(data, myAuthor) : []
}

// For the sidebar: threads with something new, and open threads. A room
// counts its own threads, as its Threads button does, without side-threads.
export function threadCounts(rows: Array<ThreadRow>) {
	const open = rows.filter((row) => !row.closedAt)
	const byRoom = new Map<RoomKey, number>()
	const unreadByRoom = new Map<RoomKey, number>()
	for (const row of open) {
		if (row.kind !== 'thread') continue
		byRoom.set(row.room, (byRoom.get(row.room) ?? 0) + 1)
		if (row.unread > 0) {
			unreadByRoom.set(row.room, (unreadByRoom.get(row.room) ?? 0) + 1)
		}
	}
	return {
		open: open.length,
		unread: open.filter((row) => row.unread > 0).length,
		byRoom,
		// Open threads with something new, by room, without favours.
		unreadByRoom,
	}
}
