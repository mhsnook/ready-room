import { describe, expect, it } from 'vitest'
import type { CrewMessageType, RunStepType, RunType } from '../../shared/crew'
import { conversationShownIn } from './crew'
import { placeRuns } from './run-parts'

const at = (second: number) =>
	new Date(Date.UTC(2026, 10, 2, 6, 0, second)).toISOString()

const step = (
	id: string,
	second: number,
	state: RunStepType['state'] = 'done'
): RunStepType => ({
	id,
	kind: 'tool',
	state,
	title: { running: id, done: id, failed: id },
	detail: null,
	error: null,
	at: at(second),
	ms: null,
})

const message = (
	id: string,
	second: number,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: at(second),
	author: 'product-1',
	authorName: 'Miles',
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

const run = (extra: Partial<RunType>): RunType => ({
	id: 1,
	agent: 'product-1',
	thread: null,
	place: 'room:product-1',
	conversation: null,
	startedAt: at(0),
	endedAt: null,
	outcome: 'working',
	messageId: null,
	steps: [],
	dropped: 0,
	error: null,
	...extra,
})

const ids = (parts: Array<RunType> | undefined) =>
	parts?.map((part) => part.steps.map((s) => s.id))

describe('placeRuns', () => {
	it('draws the steps before a message above it and the rest live', () => {
		const working = run({
			steps: [step('read', 1), step('post', 5), step('edit', 20, 'running')],
		})
		const parts = placeRuns(
			[working],
			[message('trigger', 0, { author: 'admin:me' }), message('reply', 6)],
			['product-1']
		)
		expect(ids(parts.above.get('reply'))).toEqual([['read', 'post']])
		expect(parts.above.get('reply')?.[0].outcome).toBe('done')
		expect(ids(parts.live)).toEqual([['edit']])
		expect(parts.live[0].outcome).toBe('working')
		expect(parts.under.size).toBe(0)
	})

	it('keeps a part working while the call that posted it runs', () => {
		const working = run({ steps: [step('post', 5, 'running')] })
		const parts = placeRuns([working], [message('reply', 6)], ['product-1'])
		expect(parts.above.get('reply')?.[0].outcome).toBe('working')
		expect(parts.live).toEqual([])
	})

	it('folds what followed the last message under it when the run ends', () => {
		const ended = run({
			outcome: 'done',
			endedAt: at(30),
			messageId: 'second',
			steps: [step('a', 1), step('b', 8), step('c', 12)],
			dropped: 3,
		})
		const parts = placeRuns(
			[ended],
			[message('first', 5), message('second', 10)],
			['product-1']
		)
		expect(ids(parts.above.get('first'))).toEqual([['a']])
		expect(parts.above.get('first')?.[0].dropped).toBe(3)
		expect(ids(parts.above.get('second'))).toEqual([['b']])
		expect(parts.above.get('second')?.[0].dropped).toBe(0)
		expect(ids(parts.under.get('second'))).toEqual([['c']])
	})

	it('puts how a run ended on its last part', () => {
		const failed = run({
			outcome: 'failed',
			endedAt: at(30),
			error: 'boom',
			steps: [step('a', 1)],
		})
		const parts = placeRuns([failed], [message('reply', 5)], ['product-1'])
		expect(parts.above.get('reply')?.[0]).toMatchObject({
			outcome: 'failed',
			error: 'boom',
		})
		expect(parts.under.size).toBe(0)
	})

	it('keeps a run whole when it said nothing in the timeline', () => {
		const ended = run({
			outcome: 'done',
			endedAt: at(30),
			messageId: 'trigger',
			steps: [step('a', 1)],
		})
		const parts = placeRuns(
			[ended],
			[
				message('trigger', 0, { author: 'admin:me' }),
				message('receipt', 20, { receipt: true }),
				message('earlier', 0, { at: at(-60) }),
			],
			['product-1']
		)
		expect(ids(parts.under.get('trigger'))).toEqual([['a']])
		expect(parts.above.size).toBe(0)
	})

	it('shows only the live steps of agents in the room', () => {
		const working = run({ steps: [step('a', 1)] })
		expect(placeRuns([working], [], ['command-1']).live).toEqual([])
	})

	it('shows only the runs of the conversation the room shows', () => {
		const inDm = run({ id: 1, conversation: 'memory', steps: [step('a', 1)] })
		const inReady = run({
			id: 2,
			conversation: 'shared:ready',
			steps: [step('b', 1)],
		})
		const older = run({ id: 3, conversation: null, steps: [step('c', 1)] })
		const ready = placeRuns(
			[inDm, inReady, older],
			[],
			['product-1'],
			conversationShownIn('ready')
		)
		expect(ready.live.map((r) => r.id)).toEqual([2, 3])
		const own = placeRuns(
			[inDm, inReady, older],
			[],
			['product-1'],
			conversationShownIn(null)
		)
		expect(own.live.map((r) => r.id)).toEqual([1, 3])
	})

	it("cuts a thread's run only at its posts in that thread, and another run never there", () => {
		const inThread = run({
			id: 1,
			thread: 'root',
			conversation: 'thread:root',
			steps: [step('a', 1), step('b', 6)],
		})
		const inMemory = run({
			id: 2,
			conversation: 'memory',
			steps: [step('c', 2), step('d', 8)],
		})
		const messages = [
			message('reply', 5, { place: 'thread:root', parent: 'root' }),
			message('post', 7),
		]
		const parts = placeRuns([inThread, inMemory], messages, ['product-1'])
		expect(ids(parts.above.get('reply'))).toEqual([['a']])
		expect(ids(parts.above.get('post'))).toEqual([['c']])
	})

	it("keeps another conversation's steps above what it posted here", () => {
		const fromDm = run({
			conversation: 'memory',
			outcome: 'done',
			endedAt: at(30),
			messageId: 'post',
			steps: [step('a', 1)],
		})
		const parts = placeRuns(
			[fromDm],
			[message('post', 5)],
			['product-1'],
			conversationShownIn('ready')
		)
		expect(ids(parts.above.get('post'))).toEqual([['a']])
	})
})
