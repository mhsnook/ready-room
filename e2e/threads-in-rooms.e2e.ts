import { describe, expect, it } from 'vitest'
import { handleOf } from '../shared/crew'
import { threadCounts, threadRows, threadsIn } from '../src/lib/open-threads'
import {
	eventually,
	faux,
	postInShared,
	request,
	runs,
	sharedRoom,
	startThread,
	startThreadIn,
	threads,
} from './crew'

// A thread lives in the room it was started in, and a favour where it was
// asked (#72).

const ME = 'admin:dev'

const threadOn = async (root: string) =>
	(await threads()).threads.find((thread) => thread.root.id === root)

describe('a thread in a shared room', () => {
	it('hangs off the message it was started from, with one agent', async () => {
		const asked = await postInShared(
			'ready',
			'product-1',
			'Plan the onboarding.'
		)
		const thread = await startThreadIn(
			'ready',
			'product-1',
			{ from: 'message', messageId: asked.id },
			faux('post_to_room', { body: 'On it.' })
		)
		expect(thread).toMatchObject({
			place: 'ready',
			agent: 'product-1',
			kind: 'message',
			root: { id: asked.id },
		})
		const reply = await eventually(async () =>
			(await threads()).replies[asked.id]?.find(
				(message) => message.body === 'On it.'
			)
		)
		expect(reply).toMatchObject({ author: 'product-1', parent: asked.id })
		const list = await threads()
		expect(threadsIn('ready', list, ME).map((row) => row.root.id)).toContain(
			asked.id
		)
		expect(
			threadCounts(threadRows(list, ME)).byPlace.get('ready')
		).toBeGreaterThan(0)

		const again = await request('/crew/threads', {
			body: {
				place: 'ready',
				agent: 'product-2',
				start: { from: 'message', messageId: asked.id },
			},
		})
		expect(again.status).toBe(409)
	})

	it('is where take_to_thread carries the work, with no copy in the agent’s room', async () => {
		const asked = await postInShared(
			'ready',
			'product-2',
			faux('take_to_thread', { body: 'Taking this on.' })
		)
		const thread = await eventually(() => threadOn(asked.id))
		expect(thread).toMatchObject({
			place: 'ready',
			agent: 'product-2',
			startedBy: 'product-2',
		})
		const replies = (await threads()).replies[asked.id] ?? []
		expect(replies.map((reply) => reply.body)).toContain('Taking this on.')
		const room = (await sharedRoom('ready')).messages
		expect(
			room.some((message) => message.body.startsWith('Continued in'))
		).toBe(false)
	})
})

describe('a favour asked from a thread', () => {
	it('puts its note in that thread, and lives in the thread’s room', async () => {
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: 'We ship Friday, and need this week’s sign-ups counted.',
			})
		)
		const favour = await eventually(async () =>
			(await threads()).threads.find(
				(thread) =>
					thread.kind === 'favour' && thread.root.parent === asking.root.id
			)
		)
		expect(favour).toMatchObject({
			place: 'room:command-1',
			agent: 'product-1',
			root: { place: `thread:${asking.root.id}` },
		})
	})

	it('takes no reply_in_thread that names no favour, in the admin’s thread', async () => {
		const asking = await startThread(
			'command-1',
			[
				faux('pass_note', {
					to: handleOf('command-2'),
					body: 'We plan the week on Monday. How many epics are open?',
				}),
				faux('reply_in_thread', { body: 'Never mind.' }),
			].join('\n')
		)
		const refused = await eventually(async () =>
			(await runs())
				.find(
					(run) => run.agent === 'command-1' && run.thread === asking.root.id
				)
				?.steps.find((step) => step.error?.startsWith('Name the favour'))
		)
		expect(refused.state).toBe('failed')
		const { replies } = await threads()
		const posted = Object.values(replies)
			.flat()
			.filter((reply) => reply.body === 'Never mind.')
		expect(posted).toEqual([])
	})
})
