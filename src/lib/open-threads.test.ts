import { describe, expect, it } from 'vitest'
import type {
	CrewMessageType,
	DmThreadType,
	RoomThreadType,
} from '../../shared/crew'
import {
	closedThisWeek,
	isQuiet,
	listedUnder,
	matchesFilter,
	startOfWeek,
	threadCounts,
	threadRows,
} from './open-threads'

const ME = 'admin:dev'

const message = (
	id: string,
	at: string,
	author: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at,
	author,
	authorName: author,
	body: id,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'room:product-1',
	corrected: null,
	receipt: false,
	parent: null,
	thread: null,
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

const decide = {
	kind: 'decide' as const,
	title: 'Which one?',
	actions: [{ id: 'a', label: 'This one' }],
	ref: null,
}

const thread = (
	root: CrewMessageType,
	extra: Partial<DmThreadType> = {}
): DmThreadType => ({
	root,
	agent: 'product-1',
	project: 'sunlo',
	source: null,
	startedBy: ME,
	at: root.at,
	closedAt: null,
	seenAt: null,
	...extra,
})

const room = (extra: Partial<RoomThreadType>): RoomThreadType => ({
	messages: [],
	replies: {},
	seenAt: null,
	threads: [],
	...extra,
})

describe('threadRows', () => {
	const epic = message('epic', '2026-12-01T09:00:00.000Z', ME)
	const brief = message('brief', '2026-12-02T09:00:00.000Z', ME)
	const favour = message('favour', '2026-12-03T09:00:00.000Z', 'product-1', {
		thread: { with: 'command-2', closedAt: null },
	})
	const rows = threadRows(
		[
			[
				'product-1',
				room({
					messages: [epic, favour],
					threads: [thread(epic, { seenAt: '2026-12-05T10:00:00.000Z' })],
					replies: {
						epic: [
							message('old', '2026-12-04T09:00:00.000Z', 'product-1'),
							message('new', '2026-12-06T09:00:00.000Z', 'product-1'),
							message('card', '2026-12-06T09:01:00.000Z', 'product-1', {
								card: decide,
							}),
							message('mine', '2026-12-06T09:02:00.000Z', ME),
							message('receipt', '2026-12-06T12:00:00.000Z', 'product-1', {
								receipt: true,
							}),
						],
						favour: [
							message('answer', '2026-12-03T10:00:00.000Z', 'command-2'),
						],
					},
				}),
			],
			[
				'command-1',
				room({
					messages: [brief],
					threads: [
						thread(brief, {
							agent: 'command-1',
							project: null,
							closedAt: '2026-12-05T10:00:00.000Z',
						}),
					],
				}),
			],
		],
		ME
	)

	it('lists both kinds of thread, newest written-in first', () => {
		expect(rows.map((row) => [row.kind, row.root.id])).toEqual([
			['thread', 'epic'],
			['side-thread', 'favour'],
			['thread', 'brief'],
		])
	})

	it('takes the last thing written, not a receipt, as the last activity', () => {
		expect(rows[0].lastAt).toBe('2026-12-06T09:02:00.000Z')
	})

	it("counts others' messages since the admin read it, and cards waiting", () => {
		expect(rows[0]).toMatchObject({ unread: 2, waiting: 1, room: 'product-1' })
	})

	it('gives a side-thread to the agent who asked, with the helper beside it', () => {
		expect(rows[1]).toMatchObject({
			owner: 'product-1',
			helper: 'command-2',
			unread: 0,
			project: null,
		})
	})

	it('counts open threads by room, and those with something new', () => {
		const counts = threadCounts(rows)
		expect(counts.open).toBe(2)
		expect(counts.unread).toBe(1)
		expect([...counts.byRoom]).toEqual([['product-1', 1]])
	})

	it('does not list a thread twice when its first message was a side-thread', () => {
		const both = threadRows(
			[['product-1', room({ messages: [favour], threads: [thread(favour)] })]],
			ME
		)
		expect(both.map((row) => row.kind)).toEqual(['thread'])
	})
})

describe('quiet and closed this week', () => {
	// A Sunday evening.
	const now = new Date(2026, 11, 6, 19, 0).getTime()
	const [row] = threadRows(
		[
			[
				'product-1',
				room({
					threads: [
						thread(
							message('t', new Date(2026, 11, 3, 18, 0).toISOString(), ME),
							{
								closedAt: new Date(2026, 10, 30, 0, 30).toISOString(),
							}
						),
					],
				}),
			],
		],
		ME
	)

	it('calls a thread quiet after three whole days without a message', () => {
		expect(isQuiet(row, now)).toBe(true)
		expect(isQuiet(row, new Date(2026, 11, 6, 17, 0).getTime())).toBe(false)
		expect(matchesFilter(row, 'quiet', now)).toBe(true)
		expect(matchesFilter(row, 'waiting', now)).toBe(false)
		expect(matchesFilter(row, undefined, now)).toBe(true)
	})

	it('lists a closed thread only under Waiting on you, while its card waits', () => {
		expect(listedUnder(row, undefined, now)).toBe(false)
		expect(listedUnder(row, 'quiet', now)).toBe(false)
		expect(listedUnder(row, 'waiting', now)).toBe(false)
		const waiting = { ...row, waiting: 1 }
		expect(listedUnder(waiting, 'waiting', now)).toBe(true)
		expect(listedUnder(waiting, undefined, now)).toBe(false)
	})

	it('starts the week on Monday', () => {
		expect(startOfWeek(now)).toBe(new Date(2026, 10, 30).getTime())
		expect(startOfWeek(new Date(2026, 10, 30, 8).getTime())).toBe(
			new Date(2026, 10, 30).getTime()
		)
		expect(closedThisWeek(row, now)).toBe(true)
		expect(closedThisWeek(row, new Date(2026, 11, 7, 9).getTime())).toBe(false)
	})
})
