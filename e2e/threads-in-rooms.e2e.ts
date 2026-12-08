import { describe, expect, it } from 'vitest'
import { handleOf } from '../shared/crew'
import { threadCounts, threadRows, threadsIn } from '../src/lib/open-threads'
import {
	correct,
	eventually,
	faux,
	postInShared,
	postInThread,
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
	it('hangs off the message it was started from, and the agent the admin wakes joins it', async () => {
		const asked = await postInShared(
			'ready',
			'product-1',
			'Plan the onboarding.'
		)
		const thread = await startThreadIn(
			'ready',
			{ from: 'message', messageId: asked.id },
			faux('post_to_room', { body: 'On it.' }),
			['product-1']
		)
		expect(thread).toMatchObject({
			place: 'ready',
			agent: null,
			members: ['product-1'],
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

		const withAgent = await request('/crew/threads', {
			body: {
				place: 'ready',
				agent: 'product-2',
				start: { from: 'message', messageId: asked.id },
			},
		})
		expect(withAgent.status).toBe(400)
	})

	it('wakes each agent a message names, in a conversation of its own, as members', async () => {
		const asked = await postInShared('ready', 'product-1', 'Pricing next.')
		const thread = await startThreadIn('ready', {
			from: 'message',
			messageId: asked.id,
		})
		expect(thread.members).toEqual([])
		const sent = await postInThread(
			thread.root.id,
			faux('post_to_room', { body: 'Both of us here.' }),
			['product-1', 'product-2']
		)
		expect(sent.routing).toMatchObject({
			kind: 'route',
			agents: ['product-1', 'product-2'],
		})
		const answered = await eventually(async () => {
			const replies = (await threads()).replies[asked.id] ?? []
			const authors = replies
				.filter((reply) => reply.body === 'Both of us here.')
				.map((reply) => reply.author)
				.toSorted()
			return authors.length === 2 && authors
		})
		expect(answered).toEqual(['product-1', 'product-2'])
		expect((await threadOn(asked.id))?.members.toSorted()).toEqual([
			'product-1',
			'product-2',
		])
		const conversations = (await runs())
			.filter((run) => run.thread === asked.id)
			.map((run) => `${run.agent} ${run.conversation}`)
		expect(conversations).toContain(`product-1 thread:${asked.id}`)
		expect(conversations).toContain(`product-2 thread:${asked.id}`)
	})

	it('brings in an agent a member @mentions, or one the admin corrects the message to', async () => {
		const asked = await postInShared('ready', 'product-1', 'Release notes.')
		const thread = await startThreadIn(
			'ready',
			{ from: 'message', messageId: asked.id },
			// The @ is escaped in the admin's own text, which would otherwise
			// @mention the agent itself and route there.
			faux('post_to_room', {
				body: `@${handleOf('command-2')} ${faux('post_to_room', { body: 'Counted.' })}`,
			}).replace('@', '\\u0040'),
			['product-1']
		)
		await eventually(async () =>
			(await threads()).replies[asked.id]?.find(
				(reply) => reply.author === 'command-2' && reply.body === 'Counted.'
			)
		)
		expect((await threadOn(thread.root.id))?.members).toContain('command-2')

		const sent = await postInThread(
			thread.root.id,
			faux('post_to_room', { body: 'Late, but here.' }),
			['product-1']
		)
		await correct(sent.id, ['product-2'])
		await eventually(async () =>
			(await threads()).replies[asked.id]?.find(
				(reply) =>
					reply.author === 'product-2' && reply.body === 'Late, but here.'
			)
		)
		expect((await threadOn(thread.root.id))?.members).toContain('product-2')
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
			members: ['product-2'],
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
