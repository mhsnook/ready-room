import { describe, expect, it } from 'vitest'
import { handleOf, type RoomKey } from '../shared/crew'
import {
	agentRoom,
	answer,
	closeFavour,
	closeThread,
	eventually,
	faux,
	favourAsked,
	request,
	runs,
	startThread,
	threads,
} from './crew'

// A favour's lifecycle (worker/crew/favours.ts, spec/favours/proposed.spock):
// it moves when a side's run ends. The scripted model posts only what the
// message that woke it says, so a run with no directive posts nothing, and a
// directive that does not parse fails the run. The asker's wake quotes the
// note's opening, so a directive meant for the helper goes after it. A run
// that posts nothing is not in the runs list.

const card = (title: string) =>
	faux('bring_to_admin', {
		kind: 'decide',
		title,
		body: `${title} Say which.`,
		options: ['Yes', 'No'],
	})

const replies = async (root: string) => (await threads()).replies[root] ?? []

// Long enough that the title the asker hears ends before the next line.
const OPENING =
	'We plan the week on Monday, and the admin wants the open epics counted before then, by product.'

const runsIn = async (agent: RoomKey, conversation: string) =>
	(await runs()).filter(
		(run) => run.agent === agent && run.conversation === conversation
	)

const runEnded = (agent: RoomKey, conversation: string) =>
	eventually(async () => {
		const [run] = await runsIn(agent, conversation)
		return !!run?.endedAt
	})

// The favour asked of `helper` from the thread `asked`, once it has closed.
const closedFavour = (helper: RoomKey, asked: string) =>
	eventually(async () => {
		const favour = await favourAsked(helper, asked)
		return favour.state === 'closed' && favour
	})

describe('a favour', () => {
	it('runs its helper in its own conversation, and the asker hears the reply where it asked once the run ends', async () => {
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: `We ship Friday, and the admin wants this week's sign-ups counted.\n${faux(
					'reply_to_favour',
					{
						body: faux('post_to_room', { body: 'Heard: forty-two' }),
						close: true,
					}
				)}`,
			})
		)
		const { root: note } = await favourAsked('product-1', asking.root.id)
		const reply = await eventually(async () =>
			(await replies(note.id)).find(
				(message) => message.author === 'product-1' && !message.receipt
			)
		)
		expect(reply).toMatchObject({ place: `thread:${note.id}`, parent: note.id })
		const [helperRun] = await runsIn('product-1', `favour:${note.id}`)
		expect(helperRun.thread).toBe(note.id)

		const heard = await eventually(async () =>
			(await replies(asking.root.id)).find(
				(message) => message.body === 'Heard: forty-two'
			)
		)
		expect(heard).toMatchObject({ author: 'command-1', parent: asking.root.id })
		expect(await closedFavour('product-1', asking.root.id)).toMatchObject({
			closedBy: 'helper',
		})
	})

	it('lapses when the helper’s run ends without a reply', async () => {
		const asking = await startThread(
			'command-2',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: 'Is the onboarding sketch ready? Nothing for the model to do.',
			})
		)
		const favour = await closedFavour('product-2', asking.root.id)
		expect(favour.closedBy).toBe('lapsed')
	})

	it('lapses when the helper’s run fails', async () => {
		const asking = await startThread(
			'command-2',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: `${OPENING}\nThis fails: faux post_to_room {not json}`,
			})
		)
		expect(await closedFavour('product-1', asking.root.id)).toMatchObject({
			closedBy: 'lapsed',
		})
	})

	it('closes as answered when the asker has nothing to add', async () => {
		const asking = await startThread(
			'product-1',
			faux('pass_note', {
				to: handleOf('command-2'),
				body: faux('reply_to_favour', { body: 'Twelve open epics.' }),
			})
		)
		expect(await closedFavour('command-2', asking.root.id)).toMatchObject({
			closedBy: 'answered',
		})
	})

	it('wakes the helper again for the asker’s follow-up', async () => {
		const asking = await startThread(
			'product-2',
			faux('pass_note', {
				to: handleOf('command-1'),
				body: faux('reply_to_favour', {
					body: `Three people. ${faux('reply_to_favour', { body: 'And last week?' })}`,
				}),
			})
		)
		const { root: note } = await favourAsked('command-1', asking.root.id)
		await eventually(async () =>
			(await replies(note.id)).some(
				(message) =>
					message.author === 'product-2' && message.body === 'And last week?'
			)
		)
		// The helper's second run, for the follow-up, has no directive: its
		// turn ends with no reply.
		expect(await closedFavour('command-1', asking.root.id)).toMatchObject({
			closedBy: 'lapsed',
		})
		expect(await runsIn('command-1', `favour:${note.id}`)).toHaveLength(1)
	})

	it('closes with the thread it was asked in', async () => {
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('command-2'),
				body: card('Count by cohort?'),
			})
		)
		const { root: note } = await favourAsked('command-2', asking.root.id)
		await eventually(async () =>
			(await replies(note.id)).some((reply) => reply.card)
		)
		await closeThread(asking.root.id)
		expect(await closedFavour('command-2', asking.root.id)).toMatchObject({
			closedBy: 'thread',
		})
	})

	it('sends a card answered on the asker’s turn to the helper’s memory, and goes on', async () => {
		const title = 'Count the trial accounts too?'
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: [
					OPENING,
					card(title),
					faux('reply_to_favour', {
						body: `Nine, without trials. ${faux('wait', { ms: 5000 })}`,
					}),
				].join('\n'),
			})
		)
		const { root: note } = await favourAsked('product-2', asking.root.id)
		await eventually(
			async () =>
				(await favourAsked('product-2', asking.root.id)).turn === 'asker'
		)
		const brought = (await replies(note.id)).find((reply) => reply.card)!
		await answer(brought.id, brought.card!.actions[0].id)
		expect(await favourAsked('product-2', asking.root.id)).toMatchObject({
			state: 'open',
			turn: 'asker',
		})
		const heard = await eventually(async () =>
			(await agentRoom('product-2')).messages.find(
				(message) =>
					message.body.startsWith('Heard:') && message.body.includes(title)
			)
		)
		expect(heard.author).toBe('product-2')
		expect(await closedFavour('product-2', asking.root.id)).toMatchObject({
			closedBy: 'answered',
		})
		expect(await runsIn('product-2', `favour:${note.id}`)).toHaveLength(1)
	})

	it('wakes the helper that waits on a card the admin dismisses', async () => {
		const title = 'Count the deleted accounts too?'
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: `${OPENING}\n${card(title)}`,
			})
		)
		const { root: note } = await favourAsked('product-1', asking.root.id)
		const brought = await eventually(async () =>
			(await replies(note.id)).find((reply) => reply.card)
		)
		// Its run has ended, so the favour waits on the admin alone.
		await runEnded('product-1', `favour:${note.id}`)
		await answer(brought.id, 'dismiss')
		const heard = await eventually(async () =>
			(await replies(note.id)).find((reply) => reply.body.startsWith('Heard:'))
		)
		expect(heard).toMatchObject({ author: 'product-1' })
		expect(heard.body).toContain(`dismissed your decide card: ${title}`)
		expect(await closedFavour('product-1', asking.root.id)).toMatchObject({
			closedBy: 'answered',
		})
	})

	it('can be closed by the admin, once', async () => {
		const asking = await startThread(
			'product-1',
			faux('pass_note', {
				to: handleOf('product-2'),
				body: card('Which palette?'),
			})
		)
		const { root: note } = await favourAsked('product-2', asking.root.id)
		await eventually(async () =>
			(await replies(note.id)).some((reply) => reply.card)
		)
		expect((await closeFavour(note.id)).status).toBe(200)
		expect(await closedFavour('product-2', asking.root.id)).toMatchObject({
			closedBy: 'admin',
		})
		expect((await closeFavour(note.id)).status).toBe(409)
	})
})

describe('a favour’s reply that does not reach the asker', () => {
	it('closes the favour as undelivered when the asker’s run fails on it', async () => {
		const asking = await startThread(
			'command-2',
			faux('pass_note', {
				to: handleOf('product-1'),
				body: `${OPENING}\n${faux('reply_to_favour', {
					body: 'Eleven. faux post_to_room {not json}',
				})}`,
			})
		)
		expect(await closedFavour('product-1', asking.root.id)).toMatchObject({
			closedBy: 'undelivered',
		})
	})
})

describe('a msg: link to a favour’s reply', () => {
	it('points at the note it shows under, and the favour to open', async () => {
		const asking = await startThread(
			'command-1',
			faux('pass_note', {
				to: handleOf('command-2'),
				body: `${OPENING}\n${faux('reply_to_favour', { body: 'Four, by product.' })}`,
			})
		)
		const { root: note } = await favourAsked('command-2', asking.root.id)
		const reply = await eventually(async () =>
			(await replies(note.id)).find((message) => message.author === 'command-2')
		)
		const { status, text } = await request(`/crew/messages/${reply.id}/place`)
		expect(status).toBe(200)
		expect(JSON.parse(text)).toEqual({
			place: `thread:${asking.root.id}`,
			favour: note.id,
		})
	})
})
