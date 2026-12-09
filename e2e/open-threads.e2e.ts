import { describe, expect, it } from 'vitest'
import {
	closedThisWeek,
	threadCounts,
	threadRows,
} from '../src/lib/open-threads'
import {
	answer,
	closeThread,
	eventually,
	faux,
	markSeen,
	startThread,
	threads,
} from './crew'

// Open threads builds its rows in the browser from the list of every
// thread; this is the same list, read through the API.
const ME = 'admin:dev'

const rowOf = async (root: string) => {
	const rows = threadRows(await threads(), ME)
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
			place: 'room:product-2',
			faces: ['product-2'],
			helper: null,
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
