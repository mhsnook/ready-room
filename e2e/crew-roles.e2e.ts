import { describe, expect, it } from 'vitest'
import { eventually, faux, runs, startThread, threads } from './crew'

// No agent decides in the admin's stead: bring_to_admin offers decide, know
// and escalate, and refuses a "confirm" card (acted, then asked).
describe('bring_to_admin', () => {
	it('refuses a confirm card and still brings a decide card', async () => {
		const thread = await startThread(
			'command-2',
			[
				faux('bring_to_admin', {
					kind: 'confirm',
					title: 'Archived the old dashboard',
					body: 'A kept entry covers it.',
				}),
				faux('bring_to_admin', {
					kind: 'decide',
					title: 'Archive the old dashboard?',
					body: 'Nobody has opened it this month.',
				}),
			].join('\n')
		)
		const root = thread.root.id
		const replies = await eventually(async () => {
			const all = (await threads()).replies[root] ?? []
			return all.some((reply) => reply.body === 'Done.') ? all : null
		})

		const kinds = replies.flatMap((reply) =>
			reply.card ? [reply.card.kind] : []
		)
		expect(kinds).toContain('decide')
		expect(kinds).not.toContain('confirm')

		const run = (await runs()).find(
			(one) => one.agent === 'command-2' && one.thread === root
		)
		const brought = run?.steps.filter((step) =>
			step.title.done.toLowerCase().includes('brought')
		)
		expect(brought?.map((step) => step.state).toSorted()).toEqual([
			'done',
			'failed',
		])
	})
})
