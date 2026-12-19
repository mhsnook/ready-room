import { describe, expect, it } from 'vitest'
import {
	THREAD_TITLE_MAX,
	type AgentStatusType,
	type RoomStateType,
	type ThreadType,
} from '../shared/crew'
import { threadRows } from '../src/lib/open-threads'
import {
	closeThread,
	eventually,
	listen,
	renameThread,
	startThread,
	threads,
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
