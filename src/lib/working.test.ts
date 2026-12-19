import { describe, expect, it } from 'vitest'
import {
	conversationShownIn,
	inOwnRoom,
	isWorkingIn,
	threadConversation,
} from './crew'

const working = (...conversations: Array<string>) => ({
	state: 'working',
	since: '2026-12-02T11:00:00.000Z',
	in: conversations,
})
const ownRoom = conversationShownIn(null)
const sunlo = conversationShownIn('project:sunlo')
const ready = conversationShownIn('ready')

describe('isWorkingIn', () => {
	it("shows a shared room's run in that room only, not in the agent's own", () => {
		const status = working('shared:project:sunlo')
		expect(isWorkingIn(status, sunlo)).toBe(true)
		expect(isWorkingIn(status, ownRoom)).toBe(false)
		expect(isWorkingIn(status, ready)).toBe(false)
	})

	it("shows a run in the agent's own room or one of its threads only", () => {
		for (const status of [working('memory'), working('thread:abc')]) {
			expect(isWorkingIn(status, ownRoom)).toBe(true)
			expect(isWorkingIn(status, sunlo)).toBe(false)
		}
	})

	it('shows each of several running conversations where it belongs', () => {
		const status = working('memory', 'shared:ready')
		expect(isWorkingIn(status, ownRoom)).toBe(true)
		expect(isWorkingIn(status, ready)).toBe(true)
		expect(isWorkingIn(status, sunlo)).toBe(false)
	})

	it('shows a conversation sent something no run has read yet, before its run starts', () => {
		const sent = { state: 'idle', queued: ['thread:root-1'] }
		expect(isWorkingIn(sent, threadConversation('root-1'))).toBe(true)
		expect(isWorkingIn(sent, threadConversation('root-2'))).toBe(false)
		const busy = { ...working('memory'), queued: ['shared:ready'] }
		expect(isWorkingIn(busy, ready)).toBe(true)
		expect(isWorkingIn(busy, sunlo)).toBe(false)
	})

	it('shows a status from before conversations everywhere, and idle nowhere', () => {
		const old = { state: 'working', since: '2026-12-02T11:00:00.000Z' }
		expect(isWorkingIn(old, ownRoom)).toBe(true)
		expect(isWorkingIn(old, sunlo)).toBe(true)
		expect(isWorkingIn({ state: 'idle' }, ownRoom)).toBe(false)
		expect(isWorkingIn(undefined, ownRoom)).toBe(false)
	})

	it("shows a thread's run in that thread, and on the agent's own room's entry, not in its timeline", () => {
		const status = working('thread:root-1')
		expect(isWorkingIn(status, threadConversation('root-1'))).toBe(true)
		expect(isWorkingIn(status, threadConversation('root-2'))).toBe(false)
		expect(isWorkingIn(status, conversationShownIn(null, ['root-1']))).toBe(
			false
		)
		expect(isWorkingIn(status, inOwnRoom)).toBe(true)
		expect(isWorkingIn(working('shared:ready'), inOwnRoom)).toBe(false)
	})

	it('shows a favour the agent was asked in its own room, which lists no such thread', () => {
		expect(isWorkingIn(working('thread:favour-1'), ownRoom)).toBe(true)
	})
})
