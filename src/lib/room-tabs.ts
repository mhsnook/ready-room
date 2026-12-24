import {
	isThreadPlace,
	projectOfPlace,
	roomOfPlace,
	type MessagePlaceType,
	type PlaceType,
} from '../../shared/crew'
import { browserRecord } from './browser-record'
import type { ThreadRow } from './open-threads'

// The tab of a new thread, before its first message makes it one.
export const NEW_THREAD = 'new'

// The link props for a room, by its place.
export function placeLink(place: PlaceType) {
	const room = roomOfPlace(place)
	if (room) return { to: '/room/$room' as const, params: { room } }
	const project = projectOfPlace(place)
	return project
		? { to: '/project/$key' as const, params: { key: project } }
		: { to: '/' as const }
}

export const threadLink = (root: string) => ({
	to: '/threads' as const,
	search: { thread: root },
})

// A thread's replies open in the threads page; anything else in its room.
export const messagePlaceLink = (place: MessagePlaceType) =>
	isThreadPlace(place)
		? threadLink(place.slice('thread:'.length))
		: placeLink(place)

// A room route's search: its selected tab, by the thread's first message,
// or a new thread. Without it, General. `item` is the one of the thread's
// items a link led to, by id, which its sidebar shows.
export const validateThreadSearch = (
	search: Record<string, unknown>
): { thread?: string; item?: number } => ({
	...(typeof search.thread === 'string' && { thread: search.thread }),
	...validateItemSearch(search),
})

export function validateItemSearch(search: Record<string, unknown>): {
	item?: number
} {
	const { item } = search
	const id =
		typeof item === 'number' || typeof item === 'string' ? Number(item) : 0
	return Number.isInteger(id) && id > 0 ? { item: id } : {}
}

// Selects a tab on whichever room's route is showing; null selects General.
export const withThread =
	(root: string | null) => (prev: Record<string, unknown>) => ({
		...prev,
		thread: root ?? undefined,
		item: undefined,
	})

// For each thread whose tab the admin took off the strip, by its first
// message: its latest activity then, by the server's clock, so a later
// message brings the tab back. Which tabs show is this browser's alone.
const hiddenTabs = browserRecord<string>(
	'ready-room-hidden-tabs',
	(lastAt) => lastAt
)

export const hideTab = (row: ThreadRow) =>
	hiddenTabs.set(row.root.id, row.lastAt)

export function showTab(root: string) {
	if (root in hiddenTabs.use.getState()) hiddenTabs.set(root, undefined)
}

export const useTabRows = (rows: Array<ThreadRow>, selected: string | null) =>
	tabRows(rows, hiddenTabs.use(), selected)

// A room's open threads in the order they started, as tabs. A tab taken off
// the strip comes back when someone writes in its thread, and the selected
// thread always has one, closed or not.
export function tabRows(
	rows: Array<ThreadRow>,
	hidden: Record<string, string>,
	selected: string | null
) {
	const shown = (row: ThreadRow) => {
		const lastAtHidden = hidden[row.root.id]
		return (
			!row.closedAt && (lastAtHidden === undefined || lastAtHidden < row.lastAt)
		)
	}
	// A thread started from an older message is as new as the thread.
	return rows
		.filter((row) => row.root.id === selected || shown(row))
		.toSorted((a, b) => a.thread.at.localeCompare(b.thread.at))
}
