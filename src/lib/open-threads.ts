import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { plural } from '../../shared/standards'
import {
	crew,
	isSharedPlace,
	READY_ROOM,
	roomOfPlace,
	threadStage,
	threadTitle,
	waitingOn,
	type AgentStatusType,
	type CrewKey,
	type CrewMessageType,
	type FavourType,
	type PlaceType,
	type ProjectType,
	type ThreadsType,
	type ThreadStageType,
	type ThreadType,
	type WaitingOnType,
} from '../../shared/crew'
import {
	threadCardsWaiting,
	threadsQuery,
	threadUnread,
	useStatuses,
} from './crew'
import { sharedRoomName } from './projects'

// A thread as Open threads lists it: the admin's thread with the crew,
// wherever it lives.
export type ThreadRow = {
	thread: ThreadType
	root: CrewMessageType
	title: string
	place: PlaceType
	// Everyone in the thread.
	faces: Array<CrewKey>
	project: string | null
	replies: Array<CrewMessageType>
	replyCount: number
	lastAt: string
	unread: number
	// Cards that wait on the admin.
	waiting: number
	waitingOn: WaitingOnType
	stage: ThreadStageType
	closedAt: string | null
}

type Statuses = Readonly<Record<string, AgentStatusType>>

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

// Keyed by the cached list, so rows are built once for each change to it
// or to the agents' statuses.
const rowsByList = new WeakMap<
	ThreadsType,
	{ myAuthor: string; statuses: Statuses; rows: Array<ThreadRow> }
>()

export function threadRows(
	data: ThreadsType,
	myAuthor: string,
	statuses: Statuses
) {
	const cached = rowsByList.get(data)
	if (cached?.myAuthor === myAuthor && cached.statuses === statuses) {
		return cached.rows
	}
	const rows = data.threads
		.map((thread) =>
			toRow(thread, data.replies[thread.root.id] ?? [], myAuthor, statuses)
		)
		.toSorted(byLatest)
	rowsByList.set(data, { myAuthor, statuses, rows })
	return rows
}

export const byLatest = (a: ThreadRow, b: ThreadRow) =>
	b.lastAt.localeCompare(a.lastAt)

// The admin's threads in a room.
export const threadsIn = (
	place: PlaceType,
	data: ThreadsType,
	myAuthor: string,
	statuses: Statuses
) => threadRows(data, myAuthor, statuses).filter((row) => row.place === place)

function toRow(
	thread: ThreadType,
	replies: Array<CrewMessageType>,
	myAuthor: string,
	statuses: Statuses
): ThreadRow {
	return {
		thread,
		root: thread.root,
		title: threadTitle(thread.root, thread.title),
		place: thread.place,
		faces: thread.members,
		project: thread.project,
		replies,
		...written(thread.root, replies),
		unread: threadUnread(thread, replies, myAuthor),
		waiting: threadCardsWaiting(replies),
		waitingOn: waitingOn(thread, replies, statuses),
		stage: threadStage(thread, replies),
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

export const threadFilters = ['waiting', 'wrap', 'quiet'] as const
export type ThreadFilter = (typeof threadFilters)[number]

export function matchesFilter(
	row: ThreadRow,
	filter: ThreadFilter | undefined,
	now: number
) {
	switch (filter) {
		case 'waiting':
			return row.waitingOn.state === 'you'
		case 'wrap':
			return row.stage === 'ready-to-wrap'
		case 'quiet':
			return isQuiet(row, now)
		case undefined:
			return true
	}
}

// Open, or closed with a card that still waits on the admin, which the
// sidebar's amber dot still counts.
export const stillOpen = (row: ThreadRow) =>
	!row.closedAt || row.waitingOn.state === 'you'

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
	const statuses = useStatuses()
	return data ? threadRows(data, myAuthor, statuses) : []
}

// For the sidebar: threads with something new, and open threads. A room
// counts its own threads, as its Threads button does.
export function threadCounts(rows: Array<ThreadRow>) {
	const open = rows.filter((row) => !row.closedAt)
	const byPlace = new Map<PlaceType, number>()
	const unreadByPlace = new Map<PlaceType, number>()
	for (const row of open) {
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

// The favours tray on Open threads: every open favour, each one asked,
// closed or refused since the start of today, and any whose card still waits
// on the admin, newest first.
export function favoursToday(data: ThreadsType, now: number) {
	const today = new Date(now)
	today.setHours(0, 0, 0, 0)
	const since = today.toISOString()
	return data.favours.filter(
		(favour: FavourType) =>
			favour.state === 'open' ||
			favour.root.at >= since ||
			(favour.closedAt ?? '') >= since ||
			threadCardsWaiting(data.replies[favour.root.id] ?? []) > 0
	)
}
