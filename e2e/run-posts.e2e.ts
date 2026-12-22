import { afterEach, describe, expect, it } from 'vitest'
import {
	handleOf,
	type CrewMessageType,
	type RoomStateType,
} from '../shared/crew'
import {
	agentRoom,
	answer,
	closeThread,
	eventually,
	faux,
	favourAsked,
	listen,
	postInRoom,
	postInShared,
	request,
	roomCharter,
	runs,
	sharedRoom,
	startThread,
	threads,
} from './crew'

// What a run posts lands where its conversation is (placeForRun), reaches
// the app as the event for that place, counts in the right badge, and its
// answer goes back to the conversation that brought it (conversationOf).
// The tests share one crew room, so each checks how a badge changes rather
// than what it reads.

const decide = (title: string) =>
	faux('bring_to_admin', {
		kind: 'decide',
		title,
		body: `${title} Say which.`,
		options: ['Yes', 'No'],
	})

const repliesIn = async (root: string) => (await threads()).replies[root] ?? []

const cardIn = (messages: Array<CrewMessageType>, title: string) =>
	messages.find((message) => message.card?.title === title)

// The sidebar's count of cards waiting in a room, by its place.
const openCards = async (place: string) =>
	(await sharedRoom('ready')).openCards[place] ?? 0

// The conversation whose run acknowledged the answer to the card `title`.
const heardIn = (title: string) =>
	eventually(async () =>
		(await runs()).find((run) =>
			run.steps.some(
				(step) =>
					step.detail?.startsWith('Heard:') && step.detail.includes(title)
			)
		)
	).then((run) => run.conversation)

let live: Awaited<ReturnType<typeof listen>> | null = null
afterEach(() => live?.close())

describe('a thread in an agent room', () => {
	it('keeps its run’s card and receipt, sends them as replies, and counts the card in the room', async () => {
		live = await listen()
		const before = await openCards('room:product-1')
		const thread = await startThread(
			'product-1',
			[faux('remember', { text: 'Ships small.' }), decide('Ship it?')].join(
				'\n'
			)
		)
		const root = thread.root.id
		const replies = await eventually(async () => {
			const all = await repliesIn(root)
			const done = all.some((reply) => reply.body === 'Done.')
			return done && all.some((reply) => reply.receipt) ? all : null
		})

		const card = cardIn(replies, 'Ship it?')
		const receipt = replies.find((reply) => reply.receipt)
		for (const posted of [card, receipt]) {
			expect(posted).toMatchObject({ place: `thread:${root}`, parent: root })
		}
		const timeline = (await agentRoom('product-1')).messages
		expect(timeline.map((message) => message.id)).not.toContain(card!.id)
		expect(timeline.map((message) => message.id)).not.toContain(receipt!.id)

		expect(live.about(card!.id).map((event) => event.type)).toEqual(['message'])
		expect(await openCards('room:product-1')).toBe(before + 1)
	})

	it('hears the answer to its card in the thread’s conversation', async () => {
		const thread = await startThread('product-1', decide('Merge it?'))
		const root = thread.root.id
		const card = await eventually(async () =>
			cardIn(await repliesIn(root), 'Merge it?')
		)
		live = await listen()

		await answer(card.id, 'option-1')

		const heard = await eventually(async () =>
			(await repliesIn(root)).find((reply) => reply.body.startsWith('Heard:'))
		)
		expect(heard.body).toContain('Merge it?')
		expect(heard).toMatchObject({ place: `thread:${root}`, parent: root })
		const answered = live.about(card.id)
		expect(answered.map((event) => event.type)).toEqual(['message'])
		expect(answered[0].message.answer).toMatchObject({ label: 'Yes' })
		expect(await heardIn('Merge it?')).toBe(`thread:${root}`)
	})

	it('refuses every card its run brings once the thread is closed', async () => {
		live = await listen()
		const before = await openCards('room:product-1')
		const why = 'They cut scope twice this week.'
		const thread = await startThread(
			'product-1',
			[
				faux('wait', { ms: 4000 }),
				decide('Too late?'),
				faux('propose_change', { title: 'Cut the scope', why }),
				faux('propose_charter', {
					kind: 'lesson',
					text: 'They cut scope late.',
					why,
				}),
			].join('\n')
		)
		const root = thread.root.id
		const conversation = `thread:${root}`
		await eventually(() =>
			live?.events.some(
				(event) =>
					event.type === 'cf_agent_state' &&
					'state' in event &&
					(event.state as RoomStateType).statuses['product-1']?.in?.includes(
						conversation
					)
			)
		)
		await closeThread(root)

		const ended = await eventually(async () =>
			(await runs()).find(
				(run) => run.conversation === conversation && run.endedAt
			)
		)
		const refused = ended.steps.filter((step) => step.kind === 'tool')
		expect(refused).toHaveLength(3)
		for (const step of refused) {
			expect(step.state).toBe('failed')
			expect(step.error).toContain('The admin closed this thread.')
		}
		expect((await repliesIn(root)).filter((reply) => reply.card)).toEqual([])
		expect(await openCards('room:product-1')).toBe(before)
		expect(
			(await roomCharter('product-1')).map((entry) => entry.text)
		).not.toContain('They cut scope late.')
	})

	it('still counts a card brought before the thread closed, and its answer goes to memory', async () => {
		const before = await openCards('room:product-2')
		const thread = await startThread('product-2', decide('Paint it blue?'))
		const root = thread.root.id
		const card = await eventually(async () =>
			cardIn(await repliesIn(root), 'Paint it blue?')
		)
		await closeThread(root)
		expect(await openCards('room:product-2')).toBe(before + 1)

		await answer(card.id, 'option-2')

		const heard = await eventually(async () =>
			(await agentRoom('product-2')).messages.find((message) =>
				message.body.startsWith('Heard:')
			)
		)
		expect(heard.body).toContain('Paint it blue?')
		expect(heard.place).toBe('room:product-2')
		expect(await openCards('room:product-2')).toBe(before)
	})
})

describe('a charter proposal from a thread', () => {
	it('refreshes its agent’s charter once kept', async () => {
		const thread = await startThread(
			'product-1',
			faux('propose_charter', {
				kind: 'lesson',
				text: 'They cut scope before they cut quality.',
				why: 'Twice this week.',
			})
		)
		const card = await eventually(async () =>
			(await repliesIn(thread.root.id)).find(
				(reply) => reply.card?.kind === 'charter'
			)
		)
		live = await listen()

		await answer(card.id, 'keep')

		await eventually(() =>
			live?.events.some((event) => event.type === 'charter' && 'room' in event)
		)
		expect(live.events).toContainEqual({ type: 'charter', room: 'product-1' })
	})
})

describe('a shared room', () => {
	it('keeps and counts the card its run brings, and hears the answer', async () => {
		live = await listen()
		const before = {
			ready: await openCards('ready'),
			agent: await openCards('room:command-2'),
		}
		await postInShared('ready', 'command-2', decide('Plan the week?'))
		const card = await eventually(async () =>
			cardIn((await sharedRoom('ready')).messages, 'Plan the week?')
		)
		expect(card.place).toBe('ready')
		expect(live.about(card.id).map((event) => event.type)).toEqual(['message'])
		expect(await openCards('ready')).toBe(before.ready + 1)
		expect(await openCards('room:command-2')).toBe(before.agent)

		await answer(card.id, 'option-1')

		expect(await heardIn('Plan the week?')).toBe('shared:ready')
		expect(await openCards('ready')).toBe(before.ready)
	})
})

describe('a favour', () => {
	it('keeps its helper’s card in the favour, counts it in the asker’s room, and sends the answer back to the favour', async () => {
		const before = await openCards('room:command-1')
		const helperBefore = await openCards('room:product-2')
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: decide('Lend a hand?'),
			})
		)
		const { root: note } = await favourAsked('product-2', asking.root.id)
		const card = await eventually(async () =>
			cardIn(await repliesIn(note.id), 'Lend a hand?')
		)
		expect(card).toMatchObject({ place: `thread:${note.id}`, parent: note.id })
		expect(await openCards('room:command-1')).toBe(before + 1)
		expect(await openCards('room:product-2')).toBe(helperBefore)
		// The card waits, so the favour waits on the admin, not lapsed.
		expect(await favourAsked('product-2', asking.root.id)).toMatchObject({
			state: 'open',
			turn: 'helper',
		})

		await answer(card.id, 'option-1')

		expect(await heardIn('Lend a hand?')).toBe(`favour:${note.id}`)
	})

	it('is no message to start the admin’s thread from', async () => {
		await postInRoom(
			'command-1',
			faux('pass_note', {
				to: handleOf('command-2'),
				body: 'One number, please.',
			})
		)
		const { root: note } = await favourAsked('command-2', 'One number, please.')
		expect(note.place).toBe('room:command-1')
		const started = await request('/crew/threads', {
			body: {
				place: 'room:command-1',
				start: { from: 'message', messageId: note.id },
			},
		})
		expect(started.status).toBe(409)
	})
})

describe('a favour’s cards', () => {
	it('do not count toward the replies that close a favour', async () => {
		const cards = Array.from({ length: 9 }, (_, index) =>
			decide(`Card ${index + 1}?`)
		)
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('command-2'),
				body: [
					'Nine cards, then one reply.',
					...cards,
					faux('reply_to_favour', { body: 'Done with all nine.' }),
				].join('\n'),
			})
		)
		const { root: note } = await favourAsked('command-2', asking.root.id)
		const closed = await eventually(async () => {
			const favour = await favourAsked('command-2', asking.root.id)
			return favour.state === 'closed' && favour
		})
		const replies = await repliesIn(note.id)
		expect(replies.filter((reply) => reply.card)).toHaveLength(9)
		expect(closed.closedBy).toBe('answered')
	})
})

describe('a project', () => {
	it('can be removed once its threads are in the thread table', async () => {
		const project = {
			key: 'e2e-gone',
			name: 'Gone',
			repos: [],
			url: null,
			description: '',
		}
		expect((await request('/projects', { body: project })).status).toBe(200)
		const removed = await request('/projects/e2e-gone', { method: 'DELETE' })
		expect(removed).toMatchObject({ status: 200 })
	})
})
