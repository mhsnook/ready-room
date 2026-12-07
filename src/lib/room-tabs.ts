import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DAY, type ThreadRow } from './open-threads'

// The tab of a new thread, before its first message makes it one.
export const NEW_THREAD = 'new'

// Selects a tab on whichever room's route is showing; null selects General.
export const withThread =
	(root: string | null) => (prev: Record<string, unknown>) => ({
		...prev,
		thread: root ?? undefined,
	})

// When the admin took each thread's tab off the strip, by its first message.
// Which tabs show is a convenience of this browser, so it is not synced.
const useHiddenTabs = create<Record<string, string>>()(
	persist(() => ({}), { name: 'ready-room-hidden-tabs' })
)

// What a browser keeps for itself, hidden tabs and drafts, goes after this.
export const keptSince = () => new Date(Date.now() - 30 * DAY).toISOString()

export function hideTab(root: string) {
	const since = keptSince()
	useHiddenTabs.setState(
		(hidden) => ({
			...Object.fromEntries(
				Object.entries(hidden).filter(([, at]) => at > since)
			),
			[root]: new Date().toISOString(),
		}),
		true
	)
}

export function showTab(root: string) {
	if (!(root in useHiddenTabs.getState())) return
	useHiddenTabs.setState(({ [root]: _, ...rest }) => rest, true)
}

export const useTabRows = (rows: Array<ThreadRow>, selected: string | null) =>
	tabRows(rows, useHiddenTabs(), selected)

// A room's open threads in the order they started, as tabs. A tab taken off
// the strip comes back when someone writes in its thread, and the selected
// thread always has one, closed or not.
export function tabRows(
	rows: Array<ThreadRow>,
	hidden: Record<string, string>,
	selected: string | null
) {
	const shown = (row: ThreadRow) => {
		const hiddenAt = hidden[row.root.id]
		return !row.closedAt && (hiddenAt === undefined || hiddenAt < row.lastAt)
	}
	return rows
		.filter((row) => row.root.id === selected || shown(row))
		.toSorted((a, b) => startedAt(a).localeCompare(startedAt(b)))
}

// A thread started from an older message is as new as the thread.
const startedAt = (row: ThreadRow) =>
	row.kind === 'thread' ? row.thread.at : row.root.at
