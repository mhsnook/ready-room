import { describe, expect, it } from 'vitest'
import {
	agentRoom,
	eventually,
	faux,
	postInShared,
	startThread,
	startThreadIn,
	threads,
} from './crew'

// How hard a run thinks follows where it is (effortForRun): the scripted
// model posts the thinking level its run asked for. A favour's case is a unit
// test: each pass_note takes one of the room's AGENT_WAKES_PER_HOUR, which
// the other files' favours already use up.
describe('effort by place', () => {
	it('asks for medium in a thread the admin is in', async () => {
		const thread = await startThread(
			'product-1',
			faux('effort', { tag: 'in-thread' })
		)
		const reply = await eventually(async () =>
			((await threads()).replies[thread.root.id] ?? []).find((message) =>
				message.body.startsWith('Effort in-thread:')
			)
		)
		expect(reply.body).toBe('Effort in-thread: medium')
	})

	it('asks for low in the Ready Room', async () => {
		await postInShared('ready', 'product-1', faux('effort', { tag: 'ready' }))
		const posted = await eventually(async () =>
			(await agentRoom('product-1')).messages.find((message) =>
				message.body.startsWith('Effort ready:')
			)
		)
		expect(posted.body).toBe('Effort ready: low')
	})

	it('asks for medium in a thread in a shared room', async () => {
		const asked = await postInShared('ready', 'product-1', 'Plan the launch.')
		await startThreadIn(
			'ready',
			'product-1',
			{ from: 'message', messageId: asked.id },
			faux('effort', { tag: 'shared-thread' })
		)
		const reply = await eventually(async () =>
			((await threads()).replies[asked.id] ?? []).find((message) =>
				message.body.startsWith('Effort shared-thread:')
			)
		)
		expect(reply.body).toBe('Effort shared-thread: medium')
	})
})
