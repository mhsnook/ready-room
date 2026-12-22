import { describe, expect, it } from 'vitest'
import {
	THREAD_TITLE_MAX,
	type AgentStatusType,
	type RoomStateType,
	type ThreadType,
} from '../shared/crew'
import { threadRows } from '../src/lib/open-threads'
import {
	answer,
	closeThread,
	editBrief,
	eventually,
	faux,
	listen,
	postInThread,
	projectCharter,
	renameThread,
	reopenThread,
	request,
	startThread,
	startThreadIn,
	threads,
	workspace,
} from './crew'

// What a thread waits on and what it is called (docs/threads.md), through
// the room and the scripted model.

const ME = 'admin:dev'

const rowOf = async (
	root: string,
	statuses: Record<string, AgentStatusType> = {}
) =>
	threadRows(await threads(), ME, statuses).find((row) => row.root.id === root)

describe('what a thread waits on', () => {
	it('is the agent from the moment the admin writes, then the admin once it answers', async () => {
		const socket = await listen()
		try {
			const thread = await startThread('product-2', 'Which layout first?')
			const conversation = `thread:${thread.root.id}`
			const sent = () =>
				socket.events.flatMap((event) =>
					event.type === 'cf_agent_state'
						? [(event.state as RoomStateType).statuses['product-2']]
						: []
				)
			const queued = (status: AgentStatusType | undefined) =>
				!!status?.queued?.includes(conversation)
			const running = (status: AgentStatusType | undefined) =>
				status?.state === 'working' && !!status.in?.includes(conversation)

			const row = await eventually(async () => {
				const latest = sent().at(-1)
				if (!latest || queued(latest) || running(latest)) return null
				const found = await rowOf(thread.root.id, { 'product-2': latest })
				return found?.waitingOn.state === 'you' ? found : null
			})
			expect(row.replies.at(-1)?.author).toBe('product-2')
			const first = sent().findIndex(queued)
			expect(first).toBeGreaterThanOrEqual(0)
			expect(sent().findIndex(running)).toBeGreaterThan(first)
		} finally {
			socket.close()
		}
	})

	it('has no answer once a run fails, and nothing left queued', async () => {
		const socket = await listen()
		try {
			const thread = await startThread(
				'product-2',
				'This fails: faux post_to_room {not json}'
			)
			const conversation = `thread:${thread.root.id}`
			const sent = () =>
				socket.events.flatMap((event) =>
					event.type === 'cf_agent_state'
						? [(event.state as RoomStateType).statuses['product-2']]
						: []
				)
			const failed = await eventually(async () => {
				if (!sent().some((status) => status?.queued?.includes(conversation))) {
					return null
				}
				const status = sent().at(-1)
				if (!status || status.queued?.includes(conversation)) return null
				if (status.state === 'working' && status.in?.includes(conversation)) {
					return null
				}
				const row = await rowOf(thread.root.id, { 'product-2': status })
				return row?.waitingOn.state === 'no-answer' ? row : null
			})
			expect(
				failed.replies.filter((reply) => reply.author === 'product-2')
			).toEqual(failed.replies.filter((reply) => reply.receipt))
		} finally {
			socket.close()
		}
	})
})

describe("a thread's title", () => {
	it('is its first message until the admin names it, and changes only while it is open', async () => {
		const thread = await startThread('product-1', 'Plan the streak screen')
		const root = thread.root.id
		expect(thread.title).toBeNull()

		const named = await renameThread(root, '  Streak \n screen ')
		expect(named.status).toBe(200)
		expect((JSON.parse(named.text) as ThreadType).title).toBe('Streak screen')
		expect((await rowOf(root))?.title).toBe('Streak screen')

		expect((await renameThread(root, '')).status).toBe(200)
		expect((await rowOf(root))?.title).toBe('Plan the streak screen')

		const long = await renameThread(root, 'x'.repeat(THREAD_TITLE_MAX + 1))
		expect(long.status).toBe(400)

		await closeThread(root)
		expect((await renameThread(root, 'Late')).status).toBe(409)
		expect((await renameThread('no-such-root', 'Late')).status).toBe(404)
	})
})

describe("a thread's brief", () => {
	it("takes an agent's edit with a receipt line for each change, and moves the stage", async () => {
		const thread = await startThread(
			'product-1',
			`Plan the streak screen\n${faux('edit_thread_brief', {
				title: 'Streak screen',
				goal: 'Ship the new streak screen',
				finishedWhen: [{ text: 'Layouts picked' }, { text: 'Shipped' }],
				learnings: [{ text: 'Ask for two layouts', target: 'sunlo' }],
			})}`
		)
		const root = thread.root.id
		expect((await rowOf(root))?.stage).toBe('opened')
		const row = await eventually(async () => {
			const found = await rowOf(root)
			return found?.stage === 'under-way' ? found : null
		})
		expect(row.title).toBe('Streak screen')
		expect(row.thread.brief).toMatchObject({
			goal: 'Ship the new streak screen',
			finishedWhen: [
				{ text: 'Layouts picked', done: false },
				{ text: 'Shipped', done: false },
			],
			learnings: [
				{
					text: 'Ask for two layouts',
					by: 'product-1',
					target: { project: 'sunlo' },
					keep: true,
				},
			],
		})
		const receipt = await eventually(async () =>
			(await rowOf(root))?.replies.find((reply) => reply.receipt)
		)
		expect(receipt.author).toBe('product-1')
		expect(receipt.body).toBe(
			[
				'👍 5 edits: named the thread "Streak screen"',
				'set the goal: Ship the new streak screen',
				'added "Layouts picked" to Finished when',
				'added "Shipped" to Finished when',
				'added a learning for the rules of sunlo: "Ask for two layouts"',
			].join('; ')
		)
	})

	it("takes the admin's edit from the gear with no receipt, and none once it is closed", async () => {
		const thread = await startThread('product-2', 'Which palette?')
		const root = thread.root.id
		const edited = await editBrief(root, {
			goal: 'Pick a palette',
			adminTodos: [{ text: 'Send the brand colours', done: false }],
		})
		expect(edited.status).toBe(200)
		const saved = JSON.parse(edited.text) as ThreadType
		expect(saved.brief.goal).toBe('Pick a palette')
		expect(saved.brief.adminTodos).toEqual([
			{ text: 'Send the brand colours', done: false },
		])
		const row = await rowOf(root)
		expect(row?.stage).toBe('under-way')
		expect(row?.replies.some((reply) => reply.body.includes('edit'))).toBe(
			false
		)

		const unknown = await editBrief(root, {
			learnings: [{ text: 'x', target: { project: 'no-such' } }],
		})
		expect(unknown).toEqual({
			status: 409,
			text: JSON.stringify({ error: 'No project "no-such"' }),
		})
		expect((await editBrief(root, { goal: 'x'.repeat(301) })).status).toBe(400)
		expect((await editBrief('no-such-root', { goal: 'x' })).status).toBe(404)
		await closeThread(root)
		expect((await editBrief(root, { goal: '' })).status).toBe(409)
		expect((await rowOf(root))?.stage).toBe('closed')
	})
})

const wrapUpCards = async (root: string) =>
	(await rowOf(root))?.replies.filter(
		(reply) => reply.card?.kind === 'wrap-up'
	) ?? []

const waitingWrapUp = (root: string) =>
	eventually(async () =>
		(await wrapUpCards(root)).find((card) => card.answer === null)
	)

// No status the room sends after `since` has the thread's conversation
// queued or running.
const wokeNobody = async (
	socket: Awaited<ReturnType<typeof listen>>,
	since: number,
	conversation: string
) => {
	await new Promise((resolve) => setTimeout(resolve, 1500))
	const statuses = socket.events
		.slice(since)
		.flatMap((event) =>
			event.type === 'cf_agent_state'
				? Object.values((event.state as RoomStateType).statuses)
				: []
		)
	expect(
		statuses.filter(
			(status) =>
				status.queued?.includes(conversation) ||
				status.in?.includes(conversation)
		)
	).toEqual([])
}

describe("a thread's wrap-up", () => {
	it('proposes, keeps working, proposes again, closes with the ticks, and reopens', async () => {
		const thread = await startThread(
			'product-2',
			`Plan the streak screen\n${faux('edit_thread_brief', {
				goal: 'Ship the streak screen',
				finishedWhen: [{ text: 'Shipped', done: true }],
				learnings: [
					{ text: 'Ask Keiko for two layouts', target: 'product-2' },
					{ text: 'Streaks reset at local midnight', target: 'sunlo' },
					{ text: 'Set this one aside', target: 'product-2' },
				],
			})}`
		)
		const root = thread.root.id
		const conversation = `thread:${root}`
		await eventually(async () => {
			const row = await rowOf(root)
			return row?.thread.brief.learnings.length === 3 ? row : null
		})
		await editBrief(root, {
			adminTodos: [{ text: '#14 send the brand_colours', done: false }],
		})

		await postInThread(
			root,
			faux('propose_wrap_up', { outcome: 'It shipped once.', leftovers: [] })
		)
		const first = await waitingWrapUp(root)
		expect((await rowOf(root))?.stage).toBe('ready-to-wrap')
		await answer(first.id, 'keep-working')
		const heard = await eventually(async () =>
			(await rowOf(root))?.replies.find((reply) =>
				reply.body.startsWith('Heard: ')
			)
		)
		expect(heard.author).toBe('product-2')
		expect((await rowOf(root))?.stage).toBe('under-way')

		await postInThread(
			root,
			faux('propose_wrap_up', {
				outcome: 'The streak screen shipped.',
				leftovers: [{ text: 'Announce it', as: 'todo' }],
			})
		)
		const second = await waitingWrapUp(root)
		expect(second.body).toBe('The streak screen shipped.')
		expect(second.card?.wrapUp).toMatchObject({
			finishedWhen: [{ text: 'Shipped', done: true }],
			leftovers: [
				{ text: 'Announce it', to: { agent: 'product-2', as: 'todo' } },
				{
					text: '#14 send the brand_colours',
					to: { agent: 'product-2', as: 'open-item' },
				},
			],
		})
		expect(second.card?.wrapUp?.learnings.map((l) => l.keep)).toEqual([
			true,
			true,
			true,
		])
		await editBrief(root, {
			learnings: [
				{ text: 'Ask Keiko for two layouts', target: { agent: 'product-2' } },
				{ text: 'Set this one aside', target: { agent: 'product-2' } },
			],
		})

		const socket = await listen()
		try {
			const since = socket.events.length
			await answer(second.id, 'close', {
				keep: [true, true, false],
				leftovers: [{ agent: 'product-2', as: 'todo' }, { dropped: true }],
			})
			const closed = await rowOf(root)
			expect(closed?.stage).toBe('closed')
			expect(closed?.thread.brief.outcome).toBe('The streak screen shipped.')
			expect(
				closed?.thread.brief.learnings.map((learning) => learning.keep)
			).toEqual([true, false])
			const states = (await wrapUpCards(root)).map(
				(card) => card.answer?.actionId
			)
			expect(states).toEqual(['keep-working', 'close'])
			const receipt = closed?.replies.findLast((reply) => reply.receipt)
			expect(receipt?.body).toBe(
				[
					'Wrapped up: "Ask Keiko for two layouts" to Keiko\'s memory',
					'"Streaks reset at local midnight" not kept: it is no longer in the brief',
					'"Announce it" to Keiko\'s to-dos',
					'dropped "#14 send the brand_colours"',
				].join('; ')
			)
			const desk = await workspace('product-2')
			const memory = desk.memory.map((entry) => entry.text)
			expect(memory).toContain('Ask Keiko for two layouts')
			expect(memory).not.toContain('Set this one aside')
			expect(desk.todos.map((todo) => todo.text)).toContain('Announce it')
			expect(desk.openItems.map((item) => item.title)).not.toContain(
				'#14 send the brand_colours'
			)
			expect(
				(await projectCharter('sunlo')).map((entry) => entry.text)
			).not.toContain('Streaks reset at local midnight')
			await wokeNobody(socket, since, conversation)

			const reopened = await reopenThread(root)
			expect(reopened.status).toBe(200)
			const open = JSON.parse(reopened.text) as ThreadType
			expect(open.closedAt).toBeNull()
			expect(open.brief.outcome).toBe('The streak screen shipped.')
			expect((await rowOf(root))?.stage).toBe('under-way')
			expect((await reopenThread(root)).status).toBe(409)
			await wokeNobody(socket, since, conversation)
		} finally {
			socket.close()
		}
	})

	it("is withdrawn by an agent's edit to the brief, not by the admin's, and shows the edit when proposed again", async () => {
		const thread = await startThreadIn(
			'ready',
			{ from: 'compose' },
			`Pick a palette\n${faux('wait', { ms: 6000 })}\n${faux(
				'edit_thread_brief',
				{ learnings: [{ text: 'Show two palettes', target: 'product-2' }] }
			)}`,
			['product-1']
		)
		const root = thread.root.id
		await postInThread(
			root,
			faux('propose_wrap_up', { outcome: 'Picked one.' }),
			['product-2']
		)
		const first = await waitingWrapUp(root)
		await editBrief(root, { goal: 'Pick a palette' })
		expect((await wrapUpCards(root)).map((card) => card.answer)).toEqual([null])

		const withdrawn = await eventually(async () =>
			(await wrapUpCards(root)).find((card) => card.answer)
		)
		expect(withdrawn.id).toBe(first.id)
		expect(withdrawn.answer).toMatchObject({
			actionId: 'brief-changed',
			label: 'Withdrawn: the brief changed',
			by: 'Miles',
		})
		expect((await rowOf(root))?.stage).toBe('under-way')
		const receipt = await eventually(async () =>
			(await rowOf(root))?.replies.find((reply) => reply.receipt)
		)
		expect(receipt.author).toBe('product-1')
		expect(receipt.body).toContain('withdrew the wrap-up that waited')

		await postInThread(
			root,
			faux('propose_wrap_up', { outcome: 'Picked one, from two.' }),
			['product-2']
		)
		const second = await waitingWrapUp(root)
		expect(second.card?.wrapUp?.learnings.map(({ text }) => text)).toEqual([
			'Show two palettes',
		])
	})

	it("is withdrawn by the admin's message, and closing elsewhere keeps nothing from it", async () => {
		const thread = await startThread(
			'product-1',
			`Plan the launch\n${faux('propose_wrap_up', { outcome: 'Planned.' })}`
		)
		const root = thread.root.id
		const first = await waitingWrapUp(root)
		await postInThread(
			root,
			`One more thing\n${faux('propose_wrap_up', {
				outcome: 'Planned, with one more thing.',
				leftovers: [{ text: 'Book the room', as: 'open-item' }],
			})}`
		)
		const second = await waitingWrapUp(root)
		expect(second.id).not.toBe(first.id)
		const withdrawn = (await wrapUpCards(root)).find(
			(card) => card.id === first.id
		)
		expect(withdrawn?.answer?.actionId).toBe('withdrawn')

		await closeThread(root)
		const closed = await rowOf(root)
		expect(closed?.thread.brief.outcome).toBeNull()
		expect(
			(await wrapUpCards(root)).map((card) => card.answer?.actionId)
		).toEqual(['withdrawn', 'closed'])
		expect(closed?.replies.some((reply) => reply.receipt)).toBe(false)
		expect(
			(await workspace('product-1')).openItems.map((item) => item.title)
		).not.toContain('Book the room')
		expect(
			(
				await request(`/crew/messages/${second.id}/answer`, {
					body: { actionId: 'close' },
				})
			).status
		).toBe(409)
	})
})
