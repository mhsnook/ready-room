import { describe, expect, it } from 'vitest'
import { handleOf } from '../shared/crew'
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
// model posts the thinking level its run asked for.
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

	it('asks for low in a thread in a shared room, where several agents talk', async () => {
		const asked = await postInShared('ready', 'product-1', 'Plan the launch.')
		await startThreadIn(
			'ready',
			{ from: 'message', messageId: asked.id },
			faux('effort', { tag: 'shared-thread' }),
			['product-1']
		)
		const reply = await eventually(async () =>
			((await threads()).replies[asked.id] ?? []).find((message) =>
				message.body.startsWith('Effort shared-thread:')
			)
		)
		expect(reply.body).toBe('Effort shared-thread: low')
	})

	it('asks for low in a favour', async () => {
		await postInShared(
			'ready',
			'product-1',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: faux('effort', { tag: 'favour' }),
			})
		)
		const posted = await eventually(async () =>
			Object.values((await threads()).replies)
				.flat()
				.find((message) => message.body.startsWith('Effort favour:'))
		)
		expect(posted.body).toBe('Effort favour: low')
	})

	it('asks for low in a favour asked from inside a thread', async () => {
		await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: faux('effort', { tag: 'favour-in-thread' }),
			})
		)
		// The asker's wake quotes the note, so it posts its own effort line in
		// its thread; the helper's is in the favour.
		const posted = await eventually(async () => {
			const { favours, replies } = await threads()
			return favours
				.flatMap((favour) => replies[favour.root.id] ?? [])
				.find((message) => message.body.startsWith('Effort favour-in-thread:'))
		})
		expect(posted.body).toBe('Effort favour-in-thread: low')
	})
})
