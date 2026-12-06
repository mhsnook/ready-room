import { afterEach, describe, expect, it } from 'vitest'
import { handleOf, type CrewMessageType, type RoomKey } from '../shared/crew'
import {
	agentRoom,
	answer,
	closeThread,
	eventually,
	faux,
	listen,
	postInShared,
	runs,
	sharedRoom,
	startThread,
} from './crew'

// What a run posts lands where its conversation is (placeForRun), reaches
// the app as the event for that place, counts in the right badge, and its
// answer goes back to the conversation that brought it (conversationOf).
// The tests share one crew room and run in order, so a badge they check
// counts what the tests before them left waiting.

const decide = (title: string) =>
	faux('bring_to_admin', {
		kind: 'decide',
		title,
		body: `${title} Say which.`,
		options: ['Yes', 'No'],
	})

const repliesIn = async (room: RoomKey, root: string) =>
	(await agentRoom(room)).replies[root] ?? []

const cardIn = (messages: Array<CrewMessageType>, title: string) =>
	messages.find((message) => message.card?.title === title)

const openCards = async (room: RoomKey) =>
	(await sharedRoom('ready')).openCards[room]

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
		const thread = await startThread(
			'product-1',
			[faux('remember', { text: 'Ships small.' }), decide('Ship it?')].join(
				'\n'
			)
		)
		const root = thread.root.id
		const replies = await eventually(async () => {
			const all = await repliesIn('product-1', root)
			const done = all.some((reply) => reply.body === 'Done.')
			return done && all.some((reply) => reply.receipt) ? all : null
		})

		const card = cardIn(replies, 'Ship it?')
		const receipt = replies.find((reply) => reply.receipt)
		for (const posted of [card, receipt]) {
			expect(posted).toMatchObject({ place: `thread:${root}`, parent: root })
		}
		const timeline = (await agentRoom('product-1')).messages
		expect(timeline.map((message) => message.id)).toEqual([root])

		expect(live.about(card!.id).map((event) => event.type)).toEqual(['reply'])
		expect(live.about(card!.id)[0]).toMatchObject({ place: 'room:product-1' })
		expect(await openCards('product-1')).toBe(1)
	})

	it('hears the answer to its card in the thread’s conversation', async () => {
		const thread = await startThread('product-1', decide('Merge it?'))
		const root = thread.root.id
		const card = await eventually(async () =>
			cardIn(await repliesIn('product-1', root), 'Merge it?')
		)
		live = await listen()

		await answer(card.id, 'option-1')

		const heard = await eventually(async () =>
			(await repliesIn('product-1', root)).find((reply) =>
				reply.body.startsWith('Heard:')
			)
		)
		expect(heard.body).toContain('Merge it?')
		expect(heard).toMatchObject({ place: `thread:${root}`, parent: root })
		const answered = live.about(card.id)
		expect(answered.map((event) => event.type)).toEqual(['reply'])
		expect(answered[0].message.answer).toMatchObject({ label: 'Yes' })
		expect(await heardIn('Merge it?')).toBe(`dm:${root}`)
	})

	it('still counts a card once the thread is closed, and its answer goes to memory', async () => {
		const thread = await startThread('product-2', decide('Paint it blue?'))
		const root = thread.root.id
		const card = await eventually(async () =>
			cardIn(await repliesIn('product-2', root), 'Paint it blue?')
		)
		await closeThread(root)
		expect(await openCards('product-2')).toBe(1)

		await answer(card.id, 'option-2')

		const heard = await eventually(async () =>
			(await agentRoom('product-2')).messages.find((message) =>
				message.body.startsWith('Heard:')
			)
		)
		expect(heard.body).toContain('Paint it blue?')
		expect(heard.place).toBe('room:product-2')
		expect(await openCards('product-2')).toBe(0)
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
			(await repliesIn('product-1', thread.root.id)).find(
				(reply) => reply.card?.kind === 'charter'
			)
		)
		live = await listen()

		await answer(card.id, 'keep')

		await eventually(async () =>
			live?.events.some((event) => event.type === 'charter' && 'room' in event)
		)
		expect(live.events).toContainEqual({ type: 'charter', room: 'product-1' })
	})
})

describe('a shared room', () => {
	it('keeps the card its run brings, which counts in no agent room, and hears the answer', async () => {
		live = await listen()
		await postInShared('ready', 'command-2', decide('Plan the week?'))
		const card = await eventually(async () =>
			cardIn((await sharedRoom('ready')).messages, 'Plan the week?')
		)
		expect(card.place).toBe('ready')
		expect(live.about(card.id).map((event) => event.type)).toEqual(['message'])
		expect(await openCards('command-2')).toBe(0)

		await answer(card.id, 'option-1')

		expect(await heardIn('Plan the week?')).toBe('shared:ready')
	})
})

describe('a side-thread', () => {
	it('brings its helper’s card to the helper’s own room, and the answer back to the side-thread', async () => {
		await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: decide('Lend a hand?'),
			})
		)
		const note = await eventually(async () => {
			const room = await agentRoom('command-1')
			return [...room.messages, ...Object.values(room.replies).flat()].find(
				(message) => message.thread?.with === 'product-2'
			)
		})
		const card = await eventually(async () =>
			cardIn((await agentRoom('product-2')).messages, 'Lend a hand?')
		)
		expect(card).toMatchObject({ place: 'room:product-2', parent: null })
		expect(await openCards('product-2')).toBe(1)

		await answer(card.id, 'option-1')

		expect(await heardIn('Lend a hand?')).toBe(`thread:${note.id}`)
	})
})
