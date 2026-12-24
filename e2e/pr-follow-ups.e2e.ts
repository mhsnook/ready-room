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
	postInRoom,
	postInThread,
	postWebhook,
	request,
	runs,
	settle,
	sharedRoom,
	threads,
} from './crew'

// A closed pull request's follow-ups go in a thread under its line in the
// project's room (#114), as items the admin settles there (#124).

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
		expect(await threadOf(line.id)).toBeUndefined()
	})
})

const threadOf = async (root: string) =>
	(await threads()).threads.find((one) => one.root.id === root)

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
	const items = (await threadOf(line.id))!.pullRequest
	expect(items.map((item) => item.text)).toEqual(boxes)
	return { root: line.id, ids: items.map((item) => item.id) }
}

const outcomes = async (root: string) =>
	(await threadOf(root))!.pullRequest.map((item) => item.to?.as ?? null)
const onTheList = async (ids: Array<number>) =>
	(await parked())
		.filter((item) => ids.includes(item.id))
		.map((item) => [item.text, item.state])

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

const waitingCard = (root: string) =>
	eventually(async () =>
		(await threads()).replies[root]?.find(
			(message) => message.card?.kind === 'wrap-up' && !message.answer
		)
	)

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

	it('wait in its thread and not on the list; Miles proposes, and only the admin settles', async () => {
		const { root, ids } = await leave(41, ['One', 'Two'])
		const [one, two] = ids
		expect(await onTheList(ids)).toEqual([])

		await milesRuns(root, 'mark_parked', {
			items: [`p#${one}`],
			state: 'dropped',
		})
		expect(await outcomes(root)).toEqual([null, null])
		await milesRuns(root, 'propose_outcomes', {
			proposals: [
				{ item: `p#${one}`, outcome: 'fixed-elsewhere', why: 'In the next.' },
			],
		})
		expect((await threadOf(root))?.pullRequest[0]).toMatchObject({
			to: null,
			proposal: {
				to: { as: 'fixed-elsewhere' },
				why: 'In the next.',
				by: 'product-1',
			},
		})

		// From his own room too, as when the ritual could not wake him.
		await postInRoom(
			'product-1',
			faux('propose_outcomes', {
				proposals: [
					{ item: `p#${two}`, outcome: 'not-an-issue', why: 'It is done.' },
				],
			})
		)
		await eventually(
			async () => (await threadOf(root))?.pullRequest[1].proposal
		)

		const elsewhere = { as: 'fixed-elsewhere', ref: 'tide#9' } as const
		expect((await settle(root, one, elsewhere)).status).toBe(200)
		const unfiled = await request(`/crew/threads/${root}/settle`, {
			body: { id: two, to: { as: 'filed' } },
		})
		expect(unfiled.status).toBe(400)
		await settle(root, two, { as: 'parked', text: 'Two, reworded' })
		expect((await threadOf(root))?.pullRequest).toMatchObject([
			{ id: one, to: elsewhere, proposal: null },
			{ id: two, to: { as: 'parked' }, text: 'Two, reworded' },
		])
		expect(await onTheList(ids)).toEqual([['Two, reworded', 'waiting']])
		await request('/crew/parked/state', { body: { ids: [two], state: 'done' } })
		await settle(root, two, { as: 'parked' })
		expect((await threadOf(root))?.pullRequest[1]).toMatchObject({
			to: { as: 'parked' },
			listed: { state: 'done' },
		})
		await settle(root, two, { as: 'not-an-issue' })
		expect(await onTheList(ids)).toEqual([])
	})

	it('go on the list when the admin closes the thread, and a later close gets its own', async () => {
		const { root, ids } = await leave(42, ['Three', 'Four'])
		await settle(root, ids[0], { as: 'not-an-issue' })
		await mergePullRequest(42, '- [ ] Three\n- [ ] Again')
		await eventually(
			async () => (await threadOf(root))?.pullRequest.length === 3
		)
		await closeThread(root)
		expect(await outcomes(root)).toEqual(['not-an-issue', 'parked', 'parked'])
		expect(
			await onTheList(
				(await threadOf(root))!.pullRequest.map((item) => item.id)
			)
		).toEqual([
			['Four', 'waiting'],
			['Again', 'waiting'],
		])
		expect((await settle(root, ids[1], { as: 'not-an-issue' })).status).toBe(
			409
		)
		const line = await mergePullRequest(42, '- [ ] Three\n- [ ] Five')
		const later = await eventually(async () => threadOf(line.id))
		expect(later?.pullRequest.map((item) => item.text)).toEqual(['Five'])
	})

	it('are settled as the admin chose on the wrap-up card, parked when the card left them out', async () => {
		const { root, ids } = await leave(43, ['Six', 'Seven', 'Proposed'])
		await milesRuns(root, 'propose_outcomes', {
			proposals: [
				{ item: `p#${ids[2]}`, outcome: 'not-an-issue', why: 'It is done.' },
			],
		})
		await milesRuns(root, 'propose_wrap_up', { outcome: 'All read.' })
		const card = await waitingCard(root)
		const filed = { id: ids[0], to: { as: 'filed', ref: 'tide#12' } } as const
		await answer(card.id, 'close', {
			keep: [],
			leftovers: [],
			pullRequest: [filed],
		})
		expect(await outcomes(root)).toEqual(['filed', 'parked', 'parked'])
		const replies = (await threads()).replies[root]
		expect(
			replies.find((message) => message.id === card.id)?.card?.wrapUp
				?.pullRequest
		).toEqual([
			{ ...filed, text: 'Six' },
			{ id: ids[1], text: 'Seven', to: { as: 'parked' } },
			{ id: ids[2], text: 'Proposed', to: { as: 'parked' } },
		])
		expect(replies.at(-1)?.body).toBe(
			`Wrapped up: p#${ids[0]}: Filed as tide#12; p#${ids[1]}: Parked; p#${ids[2]}: Parked`
		)
	})

	it('are settled as proposed by a close from the card that names none', async () => {
		const { root, ids } = await leave(45, ['Nine', 'Ten'])
		await milesRuns(root, 'propose_outcomes', {
			proposals: [
				{ item: `p#${ids[0]}`, outcome: 'not-an-issue', why: 'It is done.' },
			],
		})
		await milesRuns(root, 'propose_wrap_up', { outcome: 'All read.' })
		const card = await waitingCard(root)
		await answer(card.id, 'close', { keep: [], leftovers: [] })
		expect(await outcomes(root)).toEqual(['not-an-issue', 'parked'])
	})

	it('wait in a thread with nobody in it while the ritual is off', async () => {
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { enabled: false },
		})
		const line = await mergePullRequest(44, '- [ ] Eight')
		const thread = await eventually(async () => threadOf(line.id))
		expect(thread).toMatchObject({
			members: [],
			pullRequest: [{ text: 'Eight', to: null }],
		})
		await request(`/crew/rituals/${PARK_AND_MOVE_ON}`, {
			method: 'PUT',
			body: { enabled: true },
		})
	})
})
