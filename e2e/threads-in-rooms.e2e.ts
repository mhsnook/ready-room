import { describe, expect, it } from 'vitest'
import { handleOf } from '../shared/crew'
import { threadCounts, threadRows, threadsIn } from '../src/lib/open-threads'
import {
	agentRoom,
	correct,
	eventually,
	faux,
	favourAsked,
	postInShared,
	postInRoom,
	postInThread,
	runs,
	sayInShared,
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
		expect(
			threadsIn('ready', list, ME, {}).map((row) => row.root.id)
		).toContain(asked.id)
		expect(
			threadCounts(threadRows(list, ME, {})).byPlace.get('ready')
		).toBeGreaterThan(0)
	})

	it('wakes each agent a message names, in a conversation of its own, as members', async () => {
		const asked = await postInShared('ready', 'product-1', 'Pricing next.')
		const thread = await startThreadIn('ready', {
			from: 'message',
			messageId: asked.id,
		})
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
			faux('post_to_room', {
				body: `@${handleOf('command-2')} ${faux('post_to_room', { body: 'Counted.' })}`,
			}),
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
			agent: null,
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

describe('a shared room streams, as a thread does', () => {
	it("saves each woken agent's streamed answer in the room, as an answer to the message", async () => {
		const asked = await sayInShared(
			'project:sunlo',
			'Status, both of you?\nclef everyone product-1 product-2'
		)
		const answers = await eventually(async () => {
			const said = (await sharedRoom('project:sunlo')).messages.filter(
				(message) => message.wokenBy === asked.id && message.body === 'Noted.'
			)
			return said.length === 2 && said
		})
		expect(answers.map((answer) => answer.author).toSorted()).toEqual([
			'product-1',
			'product-2',
		])
	})

	it('streams the answer of an agent a correction wakes', async () => {
		const asked = await postInShared('ready', 'product-1', 'Ship date?')
		await correct(asked.id, ['product-1', 'command-1'])
		const late = await eventually(async () =>
			(await sharedRoom('ready')).messages.find(
				(message) =>
					message.author === 'command-1' && message.wokenBy === asked.id
			)
		)
		expect(late.body).toBe('Noted.')
	})
})

describe('CLEF in a shared room and its threads', () => {
	it('replies to whoever wrote last, in the room and in a thread from their message, and wakes everyone it names', async () => {
		const asked = await sayInShared(
			'project:sunlo',
			[
				'Who has the pricing copy?',
				'clef route product-2',
				faux('post_to_shared_room', {
					room: 'sunlo',
					body: 'I have it, a draft by noon.',
				}),
			].join('\n')
		)
		expect(asked.routing).toMatchObject({
			kind: 'route',
			agents: ['product-2'],
			by: 'model',
		})
		const answer = await eventually(async () =>
			(await sharedRoom('project:sunlo')).messages.find(
				(message) => message.body === 'I have it, a draft by noon.'
			)
		)
		const followUp = await sayInShared(
			'project:sunlo',
			'Noon works.\nclef reply'
		)
		expect(followUp.routing).toMatchObject({
			kind: 'reply',
			agents: ['product-2'],
		})

		const thread = await startThreadIn(
			'project:sunlo',
			{ from: 'message', messageId: answer.id },
			[
				'Which plans does it cover?',
				'clef reply',
				faux('post_to_room', { body: 'Free, Plus and Team.' }),
			].join('\n')
		)
		const first = (await threads()).replies[thread.root.id]?.[0]
		expect(first?.routing).toMatchObject({
			kind: 'reply',
			agents: ['product-2'],
		})
		await eventually(async () =>
			(await threads()).replies[thread.root.id]?.find(
				(reply) => reply.body === 'Free, Plus and Team.'
			)
		)

		const both = await postInThread(
			thread.root.id,
			[
				'Anything missing, both of you?',
				'clef everyone product-1 product-2',
				faux('post_to_room', { body: 'Nothing missing.' }),
			].join('\n')
		)
		expect(both.routing).toMatchObject({
			kind: 'everyone',
			agents: ['product-1', 'product-2'],
		})
		const authors = await eventually(async () => {
			const said = ((await threads()).replies[thread.root.id] ?? [])
				.filter((reply) => reply.body === 'Nothing missing.')
				.map((reply) => reply.author)
				.toSorted()
			return said.length === 2 && said
		})
		expect(authors).toEqual(['product-1', 'product-2'])
		expect((await threadOn(thread.root.id))?.members.toSorted()).toEqual([
			'product-1',
			'product-2',
		])
	})
})

describe('the admin’s pick from the chip', () => {
	it('beats an @mention, in the room and in a thread there', async () => {
		const body = `Ask @${handleOf('product-2')} about pricing, please.`
		const picked = { kind: 'route', agents: ['product-1'], by: 'you' }
		const asked = await postInShared('ready', 'product-1', body)
		expect(asked.routing).toEqual(picked)
		const thread = await startThreadIn('ready', { from: 'compose' }, body, [
			'product-1',
		])
		expect(thread.root.routing).toEqual(picked)
		const reply = await postInThread(thread.root.id, body, ['product-1'])
		expect(reply.routing).toEqual(picked)
		expect((await threadOn(thread.root.id))?.members).toEqual(['product-1'])
	})

	it('leaves "..." stacked', async () => {
		const asked = await postInShared('ready', 'product-1', 'More coming...')
		expect(asked.routing).toMatchObject({ kind: 'stack', agents: [] })
	})

	it('sends the message without waiting for CLEF, which may be slow or fail', async () => {
		const picked = { kind: 'route', agents: ['product-1'], by: 'you' }
		const before = Date.now()
		const slow = await postInShared(
			'ready',
			'product-1',
			'Ship notes?\nclef wait 15000'
		)
		expect(slow.routing).toEqual(picked)
		await eventually(async () =>
			(await sharedRoom('ready')).messages.some(
				(message) => message.wokenBy === slow.id
			)
		)
		expect(Date.now() - before).toBeLessThan(15_000)
		const failed = await postInShared(
			'ready',
			'product-1',
			'Ship notes?\nclef fail'
		)
		expect(failed.routing).toEqual(picked)
	})

	it('is needed to wake anyone when CLEF fails, but for an agent an @everyone names', async () => {
		const quiet = await sayInShared('ready', 'Ship notes?\nclef fail')
		expect(quiet.routing).toMatchObject({ kind: 'room', agents: [] })
		const named = await sayInShared(
			'ready',
			`@everyone, @${handleOf('product-2')} first.\nclef fail`
		)
		expect(named.routing).toMatchObject({
			kind: 'everyone',
			agents: ['product-2'],
		})
	})
})

describe('the answers to a message a thread starts from', () => {
	it('move into the thread from a shared room, and their agent joins it', async () => {
		const asked = await postInShared(
			'ready',
			'product-2',
			faux('post_to_shared_room', {
				room: 'ready',
				body: 'Three screens, I think.',
			})
		)
		const answer = await eventually(async () =>
			(await sharedRoom('ready')).messages.find(
				(message) =>
					message.wokenBy === asked.id &&
					message.body === 'Three screens, I think.'
			)
		)
		const thread = await startThreadIn('ready', {
			from: 'message',
			messageId: asked.id,
		})
		expect(thread.members).toEqual(['product-2'])
		const replies = (await threads()).replies[asked.id] ?? []
		expect(replies.map((reply) => reply.id)).toContain(answer.id)
		expect(
			(await sharedRoom('ready')).messages.some(
				(message) => message.id === answer.id
			)
		).toBe(false)
	})

	it('leave an answer that has a thread of its own where it is', async () => {
		const asked = await sayInShared(
			'ready',
			'Release plan, both of you?\nclef everyone product-1 product-2'
		)
		const answers = await eventually(async () => {
			const said = (await sharedRoom('ready')).messages.filter(
				(message) => message.wokenBy === asked.id
			)
			return said.length === 2 && said
		})
		const miles = answers.find((answer) => answer.author === 'product-1')!
		const keiko = answers.find((answer) => answer.author === 'product-2')!
		await startThreadIn('ready', { from: 'message', messageId: miles.id })
		await startThreadIn('ready', { from: 'message', messageId: asked.id })
		const replies = (await threads()).replies[asked.id] ?? []
		expect(replies.map((reply) => reply.id)).toContain(keiko.id)
		expect(replies.map((reply) => reply.id)).not.toContain(miles.id)
		expect(
			(await sharedRoom('ready')).messages.some(
				(message) => message.id === miles.id
			)
		).toBe(true)
	})

	it('take the receipt of the run that answered along', async () => {
		const asked = await postInRoom(
			'product-1',
			faux('remember', { text: 'Weeks run Monday to Friday.' })
		)
		const receipt = await eventually(async () =>
			(await agentRoom('product-1')).messages.find(
				(message) =>
					message.receipt &&
					message.body.includes('Weeks run Monday to Friday.')
			)
		)
		await startThreadIn('room:product-1', {
			from: 'message',
			messageId: asked.id,
		})
		const replies = (await threads()).replies[asked.id] ?? []
		expect(replies.map((reply) => reply.id)).toContain(receipt.id)
		expect(
			(await agentRoom('product-1')).messages.some(
				(message) => message.id === receipt.id
			)
		).toBe(false)
	})

	it("follow it into a thread from an agent's own room, posted or streamed, even when the thread starts first", async () => {
		const asked = await postInRoom(
			'command-1',
			faux('post_to_room', { body: 'The week looks full.' })
		)
		await startThreadIn('room:command-1', {
			from: 'message',
			messageId: asked.id,
		})
		const answers = await eventually(async () => {
			const said = ((await threads()).replies[asked.id] ?? []).filter(
				(reply) => reply.author === 'command-1'
			)
			return said.length >= 2 && said
		})
		expect(answers.map((reply) => reply.body)).toContain('The week looks full.')
		expect(answers.every((reply) => reply.wokenBy === asked.id)).toBe(true)
		const room = (await agentRoom('command-1')).messages
		expect(room.some((message) => message.wokenBy === asked.id)).toBe(false)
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
		const favour = await favourAsked('product-1', asking.root.id)
		expect(favour).toMatchObject({
			place: 'room:command-1',
			helper: 'product-1',
			root: { place: `thread:${asking.root.id}` },
		})
	})

	it('takes no reply_to_favour that names no favour, in the admin’s thread', async () => {
		const asking = await startThread(
			'command-1',
			[
				faux('pass_note', {
					to: handleOf('command-2'),
					body: 'We plan the week on Monday. How many epics are open?',
				}),
				faux('reply_to_favour', { body: 'Never mind.' }),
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
