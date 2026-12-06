import { describe, expect, it } from 'vitest'
import {
	conversationData,
	dmOfRun,
	dmRun,
	MAIN_RUN,
	mainRunPosted,
	placeForRun,
	placeOfRun,
	runOfConversation,
	runOfPlace,
	settledStatus,
	sharedRun,
	threadRun,
	wakeRun,
} from './runs'

const THREAD = 'mhw1-abcd1234'

describe('mainRunPosted', () => {
	it('counts a post in a room', () => {
		expect(
			mainRunPosted('product-1', [
				{ place: 'room:product-1', threadAsker: null },
			])
		).toBe(true)
	})

	it('does not count a reply in a side-thread the agent was asked in', () => {
		expect(
			mainRunPosted('product-1', [
				{ place: `thread:${THREAD}`, threadAsker: 'command-1' },
			])
		).toBe(false)
		expect(mainRunPosted('product-1', [])).toBe(false)
	})

	it('counts a reply in a side-thread the agent asked in', () => {
		expect(
			mainRunPosted('product-1', [
				{ place: `thread:${THREAD}`, threadAsker: 'product-1' },
			])
		).toBe(true)
	})
})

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

	it('wakes an agent in the conversation where its answer is read', () => {
		expect(wakeRun({ place: 'project:sunlo' })).toBe('shared:project:sunlo')
		expect(wakeRun({ place: 'room:product-1' })).toBe(MAIN_RUN)
		expect(
			wakeRun({
				place: 'room:product-1',
				thread: { root: THREAD, to: 'helper' },
			})
		).toBe(threadRun(THREAD))
		expect(
			wakeRun({
				place: 'room:product-1',
				thread: { root: THREAD, to: 'asker', run: 'shared:ready' },
			})
		).toBe('shared:ready')
		expect(
			wakeRun({
				place: 'room:product-1',
				thread: { root: THREAD, to: 'asker' },
			})
		).toBe(MAIN_RUN)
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
})

describe("a thread in an agent's room", () => {
	it('has a conversation of its own, apart from side-threads', () => {
		expect(dmRun(THREAD)).toBe(`dm:${THREAD}`)
		expect(dmOfRun(dmRun(THREAD))).toBe(THREAD)
		expect(dmOfRun(threadRun(THREAD))).toBeNull()
		expect(conversationData(dmRun(THREAD))).toEqual({ dm: THREAD })
		expect(runOfConversation(conversationData(dmRun(THREAD)))).toBe(
			dmRun(THREAD)
		)
	})

	it("wakes the agent in the thread's conversation", () => {
		expect(wakeRun({ place: 'room:product-1', dm: THREAD })).toBe(dmRun(THREAD))
	})
})

describe('placeForRun', () => {
	it("puts a thread's run's posts in the thread, under its first message", () => {
		expect(placeForRun('product-2', dmRun(THREAD))).toEqual({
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

	it("keeps a favour's cards out of the asker's side-thread", () => {
		expect(placeForRun('command-2', threadRun(THREAD))).toEqual({
			place: 'room:command-2',
			parent: null,
		})
	})

	it("falls back to the agent's own room for a run with no place", () => {
		expect(placeForRun('product-1', 'triage:sunlo:2026-12-01')).toEqual({
			place: 'room:product-1',
			parent: null,
		})
	})
})
