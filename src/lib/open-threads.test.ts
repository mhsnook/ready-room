import { describe, expect, it } from 'vitest'
import type {
	CrewMessageType,
	ThreadType,
	FavourType,
	ThreadsType,
} from '../../shared/crew'
import {
	closedThisWeek,
	isQuiet,
	listedUnder,
	matchesFilter,
	placeLabel,
	startOfWeek,
	threadCounts,
	favoursToday,
	threadRows,
	threadsIn,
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
	extra: Partial<ThreadType> = {}
): ThreadType => ({
	root,
	place: 'room:product-1',
	agent: 'product-1',
	members: ['product-1'],
	kind: 'compose',
	project: 'sunlo',
	source: null,
	startedBy: ME,
	at: root.at,
	closedAt: null,
	seenAt: null,
	title: null,
	brief: {
		context: null,
		goal: null,
		finishedWhen: [],
		adminTodos: [],
		learnings: [],
		outcome: null,
	},
	pullRequest: [],
	...extra,
})

const list = (extra: Partial<ThreadsType>): ThreadsType => ({
	threads: [],
	favours: [],
	replies: {},
	...extra,
})

describe('threadRows', () => {
	const epic = message('epic', '2026-12-01T09:00:00.000Z', ME)
	const brief = message('brief', '2026-12-02T09:00:00.000Z', ME)
	const rows = threadRows(
		list({
			threads: [
				thread(epic, { seenAt: '2026-12-05T10:00:00.000Z' }),
				thread(brief, {
					place: 'room:command-1',
					agent: 'command-1',
					project: null,
					closedAt: '2026-12-05T10:00:00.000Z',
				}),
			],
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
			},
		}),
		ME,
		{}
	)

	it('lists the threads, newest written-in first', () => {
		expect(rows.map((row) => row.root.id)).toEqual(['epic', 'brief'])
	})

	it('takes the last thing written, not a receipt, as the last activity', () => {
		expect(rows[0].lastAt).toBe('2026-12-06T09:02:00.000Z')
	})

	it("counts others' messages since the admin read it, and cards waiting", () => {
		expect(rows[0]).toMatchObject({
			unread: 2,
			waiting: 1,
			place: 'room:product-1',
		})
	})

	it('waits on the admin while nothing runs, and on the agent while its run is queued or going (#99)', () => {
		const now = Date.parse('2026-12-07T09:00:00.000Z')
		expect(rows[0].waitingOn).toEqual({ state: 'you', working: [] })
		expect(matchesFilter(rows[0], 'waiting', now)).toBe(true)
		const data = list({
			threads: rows.map((row) => row.thread),
			replies: Object.fromEntries(
				rows.map((row) => [row.root.id, row.replies])
			),
		})
		for (const status of [
			{ state: 'idle' as const, since: '', queued: ['thread:epic'] },
			{ state: 'working' as const, since: '', in: ['thread:epic'] },
		]) {
			const [working] = threadRows(data, ME, { 'product-1': status })
			expect(working.waitingOn).toEqual({
				state: 'working',
				working: ['product-1'],
			})
			expect(matchesFilter(working, 'waiting', now)).toBe(false)
		}
	})

	it('counts open threads by room, and those with something new', () => {
		const counts = threadCounts(rows)
		expect(counts.open).toBe(1)
		expect(counts.unread).toBe(1)
		expect([...counts.byPlace]).toEqual([['room:product-1', 1]])
		expect([...counts.unreadByPlace]).toEqual([['room:product-1', 1]])
	})
})

describe('a thread in a shared room', () => {
	const asked = message('asked', '2026-12-01T09:00:00.000Z', 'product-1', {
		place: 'ready',
	})
	const data = list({
		threads: [
			thread(asked, {
				place: 'ready',
				agent: null,
				members: ['product-1', 'command-1'],
				kind: 'message',
				at: '2026-12-02T09:00:00.000Z',
			}),
		],
	})

	it('lives in that room, and counts there', () => {
		const rows = threadRows(data, ME, {})
		expect(rows[0]).toMatchObject({
			place: 'ready',
			faces: ['product-1', 'command-1'],
		})
		expect(threadsIn('ready', data, ME, {}).map((row) => row.root.id)).toEqual([
			'asked',
		])
		expect(threadsIn('room:product-1', data, ME, {})).toEqual([])
		expect([...threadCounts(rows).byPlace]).toEqual([['ready', 1]])
	})
})

describe('placeLabel', () => {
	const projects = [{ key: 'sunlo', name: 'Sunlo' }]

	it('names an agent’s room, the Ready Room, and a project’s room', () => {
		expect(placeLabel('room:product-1', projects)).toBe("Miles's room")
		expect(placeLabel('ready', projects)).toBe('Ready Room')
		expect(placeLabel('project:sunlo', projects)).toBe("Sunlo's room")
	})
})

describe('quiet and closed this week', () => {
	// A Sunday evening.
	const now = new Date(2026, 11, 6, 19, 0).getTime()
	const [row] = threadRows(
		list({
			threads: [
				thread(message('t', new Date(2026, 11, 3, 18, 0).toISOString(), ME), {
					closedAt: new Date(2026, 10, 30, 0, 30).toISOString(),
				}),
			],
		}),
		ME,
		{}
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
		const waiting = {
			...row,
			waiting: 1,
			waitingOn: { state: 'you' as const, working: [] },
		}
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

describe('favoursToday', () => {
	const favour = (
		id: string,
		at: string,
		extra: Partial<FavourType> = {}
	): FavourType => ({
		root: message(id, at, 'product-1'),
		place: 'room:product-1',
		asker: 'product-1',
		helper: 'command-2',
		state: 'closed',
		turn: null,
		closedBy: 'answered',
		closedAt: at,
		seenAt: null,
		...extra,
	})
	const now = Date.parse('2026-12-10T15:00:00')
	const data = list({
		favours: [
			favour('open', '2026-12-01T09:00:00', {
				state: 'open',
				turn: 'helper',
				closedBy: null,
				closedAt: null,
			}),
			favour('today', '2026-12-10T09:00:00'),
			favour('closed-today', '2026-12-09T09:00:00', {
				closedAt: '2026-12-10T08:00:00',
			}),
			favour('old', '2026-12-08T09:00:00'),
			favour('old-card', '2026-12-08T09:00:00'),
		],
		replies: {
			'old-card': [
				message('card', '2026-12-08T09:10:00', 'command-2', { card: decide }),
			],
		},
	})

	it('keeps the open ones, those of today, and those whose card waits', () => {
		expect(favoursToday(data, now).map((one) => one.root.id)).toEqual([
			'open',
			'today',
			'closed-today',
			'old-card',
		])
	})
})
