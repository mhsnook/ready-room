import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { projectPlace } from '../shared/crew'
import { PARK_AND_MOVE_ON } from '../shared/rituals'
import {
	agentRoom,
	answer,
	closeThread,
	eventually,
	faux,
	parked,
	postInThread,
	postWebhook,
	putBack,
	request,
	runs,
	settle,
	sharedRoom,
	threads,
} from './crew'

// A closed pull request's follow-ups go in a thread under its line in the
// project's room (#114), which owns the items it left (#124).

const PROJECT = 'follow-ups'
const REPO = 'example/follow-ups'

async function mergePullRequest(number: number, body: string) {
	const at = new Date().toISOString()
	const status = await postWebhook('pull_request', {
		action: 'closed',
		repository: { full_name: REPO },
		pull_request: {
			number,
			title: `Ask once, take ${number}`,
			html_url: `https://github.com/${REPO}/pull/${number}`,
			state: 'closed',
			body,
			author_association: 'OWNER',
			updated_at: at,
			closed_at: at,
			merged_at: at,
			merge_commit_sha: 'a'.repeat(40),
		},
	})
	expect(status).toBe(200)
	const room = await sharedRoom(projectPlace(PROJECT))
	return room.messages.findLast((message) => message.github?.number === number)!
}

describe("a closed pull request's follow-ups", () => {
	beforeAll(async () => {
		const project = await request('/projects', {
			body: {
				key: PROJECT,
				name: 'Follow-ups',
				repos: [REPO],
				url: null,
				description: '',
			},
		})
		expect(project.status).toBe(200)
		const ritual = await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { prompt: faux('post_to_room', { body: 'Triaged.' }) },
		})
		expect(ritual.status).toBe(200)
	})

	afterAll(async () => {
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}/prompt`, {
			method: 'DELETE',
		})
	})

	it('land in a thread under its line, with Miles in it, and not in his room', async () => {
		const line = await mergePullRequest(31, '- [ ] Tick the dashboard')
		expect(line).toMatchObject({
			author: 'github',
			github: { action: 'merged' },
		})
		const thread = await eventually(async () =>
			(await threads()).threads.find((one) => one.root.id === line.id)
		)
		expect(thread).toMatchObject({
			place: projectPlace(PROJECT),
			project: PROJECT,
			members: ['product-1'],
			closedAt: null,
		})
		const reply = await eventually(async () =>
			(await threads()).replies[line.id]?.find(
				(message) => message.body === 'Triaged.'
			)
		)
		expect(reply).toMatchObject({ author: 'product-1', parent: line.id })
		const room = await agentRoom('product-1')
		expect(room.messages.some((message) => message.body === 'Triaged.')).toBe(
			false
		)
	})

	it('is the only thread a line can have, and there is none for a pull request that left nothing', async () => {
		const line = await mergePullRequest(32, '')
		const started = await request('/crew/threads', {
			body: {
				place: projectPlace(PROJECT),
				start: { from: 'message', messageId: line.id },
			},
		})
		expect(started.status).toBe(409)
		const list = await threads()
		expect(list.threads.some((one) => one.root.id === line.id)).toBe(false)
	})
})

const thread = async (root: string) =>
	(await threads()).threads.find((one) => one.root.id === root)
const itemsOf = async (root: string) =>
	(await parked()).filter((item) => item.thread === root)

// Merges a pull request with these boxes, and returns its thread's root and
// items once Miles's run there is over.
async function leave(number: number, boxes: Array<string>) {
	const line = await mergePullRequest(
		number,
		boxes.map((box) => `- [ ] ${box}`).join('\n')
	)
	await eventually(async () =>
		(await threads()).replies[line.id]?.some(
			(message) => message.body === 'Triaged.'
		)
	)
	const items = (await itemsOf(line.id)).toSorted((a, b) => a.id - b.id)
	expect(items.map((item) => item.text)).toEqual(boxes)
	return { root: line.id, ids: items.map((item) => item.id) }
}

const states = async (ids: Array<number>) => {
	const all = await parked()
	return ids.map((id) => all.find((item) => item.id === id)?.state)
}

// One of Miles's runs in the thread, which calls `tool` once.
async function milesRuns(
	root: string,
	tool: string,
	args: Record<string, unknown>
) {
	const ended = async () =>
		(await runs()).filter(
			(run) => run.conversation === `thread:${root}` && run.endedAt
		)
	const before = new Set((await ended()).map((run) => run.id))
	await postInThread(root, faux(tool, args), ['product-1'])
	await eventually(async () =>
		(await ended()).some((run) => !before.has(run.id))
	)
}

describe("a pull request's items", () => {
	beforeAll(async () => {
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { prompt: faux('post_to_room', { body: 'Triaged.' }) },
		})
	})

	afterAll(async () => {
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}/prompt`, {
			method: 'DELETE',
		})
	})

	it('wait in its thread; Miles proposes, and only the admin settles', async () => {
		const { root, ids } = await leave(41, ['One', 'Two'])
		const [one, two] = ids
		expect(await states(ids)).toEqual(['waiting', 'waiting'])
		expect(await thread(root)).toMatchObject({ toDecide: 2 })

		// Neither of the agent's tools settles an item in a thread.
		await milesRuns(root, 'mark_parked', {
			items: [`p#${one}`],
			outcome: 'not-an-issue',
		})
		expect(await states(ids)).toEqual(['waiting', 'waiting'])
		await milesRuns(root, 'propose_outcomes', {
			proposals: [
				{ item: `p#${one}`, outcome: 'fixed-elsewhere', why: 'In the next.' },
			],
		})
		const proposed = await eventually(async () =>
			(await itemsOf(root)).find((item) => item.proposal)
		)
		expect(proposed).toMatchObject({
			id: one,
			state: 'waiting',
			proposal: {
				outcome: 'fixed-elsewhere',
				why: 'In the next.',
				by: 'product-1',
			},
		})

		expect(
			(await settle([one], { outcome: 'fixed-elsewhere', issue: 'tide#9' }))
				.status
		).toBe(200)
		expect((await settle([two], { outcome: 'filed' })).status).toBe(400)
		expect(await thread(root)).toMatchObject({ toDecide: 1 })
		await settle([two], { outcome: 'parked', text: 'Two, reworded' })
		expect(await itemsOf(root)).toMatchObject([
			{ id: two, state: 'parked', text: 'Two, reworded' },
			{ id: one, state: 'fixed-elsewhere', issue: 'tide#9', proposal: null },
		])
		expect((await putBack([one])).status).toBe(200)
		expect(await states(ids)).toEqual(['waiting', 'parked'])
		expect(await thread(root)).toMatchObject({ toDecide: 1 })
	})

	it('go on the list when the admin closes the thread, and a later close gets its own', async () => {
		const { root, ids } = await leave(42, ['Three', 'Four'])
		await settle([ids[0]], { outcome: 'not-an-issue' })
		await mergePullRequest(42, '- [ ] Three\n- [ ] Again')
		const again = await eventually(async () =>
			(await parked()).find((item) => item.text === 'Again')
		)
		expect(again).toMatchObject({ state: 'waiting', thread: root })
		await closeThread(root)
		expect(await states([...ids, again.id])).toEqual([
			'not-an-issue',
			'parked',
			'parked',
		])
		expect(await thread(root)).toMatchObject({ toDecide: 0 })
		expect((await putBack(ids)).status).toBe(409)
		const line = await mergePullRequest(42, '- [ ] Three\n- [ ] Five')
		const later = await eventually(async () =>
			(await parked()).find((item) => item.text === 'Five')
		)
		expect(later).toMatchObject({ state: 'waiting', thread: line.id })
	})

	it('each need an outcome to close from the wrap-up card', async () => {
		const { root, ids } = await leave(43, ['Six', 'Seven'])
		await milesRuns(root, 'propose_wrap_up', { outcome: 'All read.' })
		const card = await eventually(async () =>
			(await threads()).replies[root]?.find(
				(message) => message.card?.kind === 'wrap-up' && !message.answer
			)
		)
		const filed = { id: ids[0], outcome: 'filed', issue: 'tide#12' } as const
		await expect(
			answer(card.id, 'close', { keep: [], leftovers: [], items: [filed] })
		).rejects.toThrow(`Choose an outcome for p#${ids[1]} first`)
		expect(await states(ids)).toEqual(['waiting', 'waiting'])
		await answer(card.id, 'close', {
			keep: [],
			leftovers: [],
			items: [filed, { id: ids[1], outcome: 'parked' }],
		})
		expect(await states(ids)).toEqual(['filed', 'parked'])
		const replies = (await threads()).replies[root]
		expect(
			replies.find((message) => message.id === card.id)?.card?.wrapUp?.items
		).toEqual([
			{ id: ids[0], text: 'Six', state: 'filed', issue: 'tide#12' },
			{ id: ids[1], text: 'Seven', state: 'parked', issue: null },
		])
		expect(replies.at(-1)?.body).toBe(
			`Wrapped up: p#${ids[0]}: Filed as tide#12; p#${ids[1]}: Parked`
		)
	})

	it('wait in a thread with nobody in it while the ritual is off', async () => {
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { enabled: false },
		})
		const line = await mergePullRequest(44, '- [ ] Eight')
		const items = await eventually(async () => {
			const found = await itemsOf(line.id)
			return found.length ? found : null
		})
		expect(items).toMatchObject([{ state: 'waiting', agent: null }])
		expect(await thread(line.id)).toMatchObject({ members: [], toDecide: 1 })
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { enabled: true },
		})
	})
})
