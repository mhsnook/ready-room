import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { openingLines } from '../../shared/blocks'
import { plural } from '../../shared/standards'
import {
	crew,
	isCrewKey,
	isFavour,
	isSharedPlace,
	READY_ROOM,
	roomOfPlace,
	type CrewKey,
	type CrewMessageType,
	type PlaceType,
	type ProjectType,
	type ThreadsType,
	type ThreadType,
} from '../../shared/crew'
import { threadCardsWaiting, threadsQuery, threadUnread } from './crew'
import { sharedRoomName } from './projects'

// A thread as Open threads lists it: the admin's thread with an agent, or a
// favour one agent asked of another, wherever it lives.
export type ThreadRow = {
	thread: ThreadType
	root: CrewMessageType
	place: PlaceType
	// The agents shown for it: everyone in the thread, or the one who asked
	// for the favour.
	faces: Array<CrewKey>
	// The agent asked, in a favour.
	helper: CrewKey | null
	project: string | null
	replies: Array<CrewMessageType>
	replyCount: number
	lastAt: string
	unread: number
	waiting: number
	closedAt: string | null
}

export const threadTitle = (root: CrewMessageType) =>
	openingLines(root.body, 80) || 'Images'

// "Miles's room", "Ready Room", "Sunlo's room".
export function placeLabel(
	place: PlaceType,
	projects: ReadonlyArray<Pick<ProjectType, 'key' | 'name'>>
) {
	const room = roomOfPlace(place)
	if (room) return `${crew[room].name}'s room`
	if (place === READY_ROOM) return 'Ready Room'
	return isSharedPlace(place) ? sharedRoomName(place, projects) : place
}

// Keyed by the cached list, so rows are built once for each change to it.
const rowsByList = new WeakMap<
	ThreadsType,
	{ myAuthor: string; rows: Array<ThreadRow> }
>()

export function threadRows(data: ThreadsType, myAuthor: string) {
	const cached = rowsByList.get(data)
	if (cached?.myAuthor === myAuthor) return cached.rows
	const rows = data.threads
		.map((thread) =>
			toRow(thread, data.replies[thread.root.id] ?? [], myAuthor)
		)
		.toSorted(byLatest)
	rowsByList.set(data, { myAuthor, rows })
	return rows
}

export const byLatest = (a: ThreadRow, b: ThreadRow) =>
	b.lastAt.localeCompare(a.lastAt)

// The admin's threads in a room, without the favours asked there.
export const threadsIn = (
	place: PlaceType,
	data: ThreadsType,
	myAuthor: string
) =>
	threadRows(data, myAuthor).filter((row) => row.place === place && !row.helper)

function toRow(
	thread: ThreadType,
	replies: Array<CrewMessageType>,
	myAuthor: string
): ThreadRow {
	const favour = isFavour(thread)
	return {
		thread,
		root: thread.root,
		place: thread.place,
		faces:
			favour && isCrewKey(thread.startedBy)
				? [thread.startedBy]
				: thread.members,
		helper: favour ? thread.agent : null,
		project: thread.project,
		replies,
		...written(thread.root, replies),
		unread: threadUnread(thread, replies, myAuthor),
		waiting: threadCardsWaiting(replies),
		closedAt: thread.closedAt,
	}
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
// counts its own threads, as its Threads button does, without favours.
export function threadCounts(rows: Array<ThreadRow>) {
	const open = rows.filter((row) => !row.closedAt)
	const byPlace = new Map<PlaceType, number>()
	const unreadByPlace = new Map<PlaceType, number>()
	for (const row of open) {
		if (row.helper) continue
		byPlace.set(row.place, (byPlace.get(row.place) ?? 0) + 1)
		if (row.unread > 0) {
			unreadByPlace.set(row.place, (unreadByPlace.get(row.place) ?? 0) + 1)
		}
	}
	return {
		open: open.length,
		unread: open.filter((row) => row.unread > 0).length,
		byPlace,
		unreadByPlace,
	}
}
