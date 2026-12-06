import { describe, expect, it } from 'vitest'
import { roomKeys } from '../shared/crew'
import {
	closedThisWeek,
	threadCounts,
	threadRows,
} from '../src/lib/open-threads'
import {
	agentRoom,
	answer,
	closeThread,
	eventually,
	faux,
	markSeen,
	startThread,
} from './crew'

// Open threads builds its rows in the browser from every agent room's
// snapshot; these are the same snapshots, read through the API.
const ME = 'admin:dev'

const rowOf = async (root: string) => {
	const rooms = await Promise.all(
		roomKeys.map(async (room) => [room, await agentRoom(room)] as const)
	)
	const rows = threadRows(rooms, ME)
	return { row: rows.find((one) => one.root.id === root), rows }
}

describe('Open threads', () => {
	it('lists a thread with its card waiting, marks it read, and moves it to closed', async () => {
		const thread = await startThread(
			'product-2',
			faux('bring_to_admin', {
				kind: 'decide',
				title: 'Which layout?',
				body: 'Which layout? Say which.',
				options: ['Wide', 'Narrow'],
			})
		)
		const root = thread.root.id
		const { row } = await eventually(async () => {
			const found = await rowOf(root)
			return found.row?.waiting ? found : null
		})
		expect(row).toMatchObject({
			kind: 'thread',
			room: 'product-2',
			owner: 'product-2',
			waiting: 1,
			closedAt: null,
		})
		expect(row!.unread).toBeGreaterThan(0)

		await markSeen(`thread:${root}`)
		const seen = (await rowOf(root)).row!
		expect(seen.unread).toBe(0)
		expect(seen.waiting).toBe(1)

		const card = seen.replies.find(
			(reply) => reply.card?.title === 'Which layout?'
		)
		await answer(card!.id, card!.card!.actions[0].id)
		await eventually(async () => (await rowOf(root)).row?.waiting === 0)

		const before = threadCounts((await rowOf(root)).rows).open
		await closeThread(root)
		const after = await rowOf(root)
		expect(after.row!.closedAt).not.toBeNull()
		expect(closedThisWeek(after.row!, Date.now())).toBe(true)
		expect(threadCounts(after.rows).open).toBe(before - 1)
	})
})
