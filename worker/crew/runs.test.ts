import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { Sql } from './paintings'
import { roomTable } from './rituals.fixture'
import {
	INPUT_QUEUED_MS,
	queuedConversations,
	conversationData,
	effortForRun,
	favourOfRun,
	favourRun,
	MAIN_RUN,
	placeForRun,
	placeOfRun,
	runOfConversation,
	runOfPlace,
	settledStatus,
	sharedRun,
	threadOfRun,
	threadRun,
	wakeRun,
	WEEKLY_BRIEF_SIGNAL,
} from './runs'

const THREAD = 'mhw1-abcd1234'

describe('settledStatus', () => {
	const T1 = '2026-10-30T10:01:00.000Z'
	const T3 = '2026-10-30T10:03:00.000Z'

	it('shows working since the first running run started', () => {
		expect(settledStatus({ state: 'idle', since: T1 }, T1, T3)).toEqual({
			state: 'working',
			since: T1,
		})
		expect(settledStatus(undefined, T1, T3)).toEqual({
			state: 'working',
			since: T1,
		})
	})

	it('moves the start to the run still going when the first one ends', () => {
		expect(
			settledStatus(
				{ state: 'working', since: '2026-10-30T09:00:00.000Z' },
				T1,
				T3
			)
		).toEqual({ state: 'working', since: T1 })
	})

	it('goes idle when no run is going', () => {
		expect(settledStatus({ state: 'working', since: T1 }, null, T3)).toEqual({
			state: 'idle',
			since: T3,
		})
	})

	it('changes nothing when the status already shows the runs', () => {
		expect(settledStatus({ state: 'working', since: T1 }, T1, T3)).toBeNull()
		expect(settledStatus({ state: 'idle', since: T1 }, null, T3)).toBeNull()
	})
})

describe('conversations', () => {
	it('gives each shared room a conversation, and the own room the main one', () => {
		expect(runOfPlace('ready')).toBe('shared:ready')
		expect(runOfPlace('project:sunlo')).toBe('shared:project:sunlo')
		expect(runOfPlace('room:product-1')).toBe(MAIN_RUN)
		expect(placeOfRun('shared:project:sunlo')).toBe('project:sunlo')
		expect(placeOfRun(MAIN_RUN)).toBeNull()
		expect(placeOfRun(threadRun(THREAD))).toBeNull()
	})

	it('creates each conversation with where it is, and reads it back', () => {
		for (const run of [MAIN_RUN, sharedRun('ready'), threadRun(THREAD)]) {
			expect(runOfConversation(conversationData(run))).toBe(run)
		}
		expect(conversationData(MAIN_RUN)).toBeUndefined()
		expect(conversationData(sharedRun('project:sunlo'))).toEqual({
			place: 'project:sunlo',
		})
	})

	it("runs a shared room's thread at low effort, and the admin's thread with one agent at medium", () => {
		const shared = conversationData(threadRun(THREAD), { shared: true })
		expect(shared).toEqual({ thread: THREAD, shared: true })
		expect(runOfConversation(shared)).toBe(threadRun(THREAD))
		expect(effortForRun(threadRun(THREAD), { kind: 'user' }, shared)).toBe(
			'low'
		)
		expect(
			effortForRun(
				threadRun(THREAD),
				{ kind: 'user' },
				conversationData(threadRun(THREAD))
			)
		).toBe('medium')
	})

	it('wakes an agent in the conversation where its answer is read', () => {
		expect(wakeRun({ place: 'project:sunlo' })).toBe('shared:project:sunlo')
		expect(wakeRun({ place: 'room:product-1' })).toBe(MAIN_RUN)
		expect(wakeRun({ place: 'room:product-1', thread: { root: THREAD } })).toBe(
			threadRun(THREAD)
		)
		expect(
			wakeRun({
				place: 'room:product-1',
				favour: { root: THREAD, to: 'helper', run: 'shared:ready' },
			})
		).toBe(favourRun(THREAD))
		expect(
			wakeRun({
				place: 'room:product-1',
				favour: { root: THREAD, to: 'asker', run: 'shared:ready' },
			})
		).toBe('shared:ready')
	})
})

describe('settledStatus with conversations', () => {
	const T1 = '2026-10-30T10:01:00.000Z'
	const T3 = '2026-10-30T10:03:00.000Z'

	it('says which conversations are running, and changes when they do', () => {
		const status = settledStatus(undefined, T1, T3, ['memory', 'shared:ready'])
		expect(status).toEqual({
			state: 'working',
			since: T1,
			in: ['memory', 'shared:ready'],
		})
		expect(
			settledStatus(status!, T1, T3, ['memory', 'shared:ready'])
		).toBeNull()
		expect(settledStatus(status!, T1, T3, ['memory'])).toEqual({
			state: 'working',
			since: T1,
			in: ['memory'],
		})
	})
	it('says which conversations were sent something no run has read, idle or working', () => {
		const T2 = '2026-10-30T10:02:00.000Z'
		const idle = { state: 'idle' as const, since: T1 }
		const sent = settledStatus(idle, null, T3, [], ['thread:a'])
		expect(sent).toEqual({ state: 'idle', since: T1, queued: ['thread:a'] })
		expect(settledStatus(sent!, null, T3, [], ['thread:a'])).toBeNull()
		expect(settledStatus(sent!, null, T3)).toEqual(idle)
		expect(settledStatus(sent!, T2, T3, ['thread:a'], ['memory'])).toEqual({
			state: 'working',
			since: T2,
			in: ['thread:a'],
			queued: ['memory'],
		})
	})
})

describe('a thread', () => {
	it('has a conversation of its own, whatever kind it is', () => {
		expect(threadOfRun(threadRun(THREAD))).toBe(THREAD)
		expect(threadOfRun(MAIN_RUN)).toBeNull()
		expect(threadOfRun(sharedRun('ready'))).toBeNull()
		expect(conversationData(threadRun(THREAD))).toEqual({ thread: THREAD })
		expect(runOfConversation({ dm: THREAD })).toBe(threadRun(THREAD))
	})
})

describe('placeForRun', () => {
	it("puts a thread's run's posts in the thread, under its first message", () => {
		expect(placeForRun('product-2', threadRun(THREAD))).toEqual({
			place: `thread:${THREAD}`,
			parent: THREAD,
		})
	})

	it("puts a shared room's run's posts in that room", () => {
		expect(placeForRun('product-2', sharedRun('ready'))).toEqual({
			place: 'ready',
			parent: null,
		})
		expect(placeForRun('product-2', sharedRun('project:sunlo'))).toEqual({
			place: 'project:sunlo',
			parent: null,
		})
	})

	it("puts the main run's posts in the agent's own room", () => {
		expect(placeForRun('product-2', MAIN_RUN)).toEqual({
			place: 'room:product-2',
			parent: null,
		})
	})

	it("puts a favour's posts in the favour, its helper's cards too", () => {
		expect(placeForRun('command-2', threadRun(THREAD))).toEqual({
			place: `thread:${THREAD}`,
			parent: THREAD,
		})
	})

	it("falls back to the agent's own room for a run with no place", () => {
		expect(placeForRun('product-1', 'triage:sunlo:2026-12-01')).toEqual({
			place: 'room:product-1',
			parent: null,
		})
	})
})

const user = { kind: 'user' } as const
const signal = (type: string) => ({ kind: 'signal', type }) as const

describe('effortForRun', () => {
	it('thinks at medium in a thread the admin is in', () => {
		expect(effortForRun(threadRun(THREAD), user)).toBe('medium')
		expect(effortForRun(threadRun(THREAD), signal('thread.start'))).toBe(
			'medium'
		)
		expect(effortForRun(threadRun(THREAD), signal('crew.answer'))).toBe(
			'medium'
		)
	})

	it('thinks at low for a favour, whatever wakes its run', () => {
		const favour = conversationData(favourRun(THREAD))
		expect(favour).toEqual({ favour: THREAD })
		for (const type of ['favour.note', 'favour.message', 'crew.answer']) {
			expect(effortForRun(favourRun(THREAD), signal(type), favour)).toBe('low')
		}
		expect(runOfConversation(favour)).toBe(favourRun(THREAD))
		expect(favourOfRun(favourRun(THREAD))).toBe(THREAD)
		expect(threadOfRun(favourRun(THREAD))).toBeNull()
		// A favour's conversation from before favours had their own kind.
		const legacy = { thread: THREAD, favour: true as const }
		expect(runOfConversation(legacy)).toBe(threadRun(THREAD))
		expect(effortForRun(threadRun(THREAD), signal('crew.answer'), legacy)).toBe(
			'low'
		)
		expect(placeForRun('product-1', favourRun(THREAD))).toEqual({
			place: `thread:${THREAD}`,
			parent: THREAD,
		})
	})

	it('thinks at low in the agent’s own room and the shared rooms', () => {
		expect(effortForRun(MAIN_RUN, user)).toBe('low')
		expect(effortForRun(MAIN_RUN, signal('crew.answer'))).toBe('low')
		expect(effortForRun(MAIN_RUN, signal('thread.reply'))).toBe('low')
		expect(
			effortForRun(sharedRun('ready'), signal('shared-room.message'))
		).toBe('low')
		expect(
			effortForRun(sharedRun('project:sunlo'), signal('shared-room.message'))
		).toBe('low')
	})

	it('thinks at medium for the weekly brief', () => {
		expect(effortForRun(sharedRun('ready'), signal(WEEKLY_BRIEF_SIGNAL))).toBe(
			'medium'
		)
	})

	it('thinks at low for a triage, whose conversation reads as memory', () => {
		expect(
			effortForRun(
				runOfConversation({ triage: true, project: 'sunlo' }),
				signal('feedback.triage')
			)
		).toBe('low')
	})
})

describe('queuedConversations', () => {
	it('counts an unread input as queued for INPUT_QUEUED_MS, and no longer', () => {
		const db = new DatabaseSync(':memory:')
		db.exec(roomTable('conversation_input'))
		const sql: Sql = <T>(
			strings: TemplateStringsArray,
			...values: Array<string | number | null>
		) => db.prepare(strings.join('?')).all(...values) as Array<T>
		const at = Date.parse('2026-12-01T10:00:00.000Z')
		const sent = (conversation: string, ago: number) =>
			sql`
				insert into conversation_input (agent, conversation, at)
				values ('product-1', ${conversation}, ${new Date(at - ago).toISOString()})`
		sent('thread:lost', INPUT_QUEUED_MS + 1)
		sent('thread:b', INPUT_QUEUED_MS)
		sent('thread:b', 0)
		sent('memory', 1000)
		expect(queuedConversations(sql, 'product-1', at)).toEqual([
			'memory',
			'thread:b',
		])
		expect(queuedConversations(sql, 'product-2', at)).toEqual([])
	})
})
