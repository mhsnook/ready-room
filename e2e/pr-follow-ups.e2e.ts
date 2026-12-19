import { createHmac, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PARK_AND_MOVE_ON } from '../shared/rituals'
import {
	agentRoom,
	eventually,
	faux,
	FAUX_WEBHOOK_SECRET,
	ORIGIN,
	request,
	sharedRoom,
	threads,
} from './crew'

// A closed pull request's follow-ups go in a thread under its line in the
// project's room (#114).

const PROJECT = 'follow-ups'
const REPO = 'example/follow-ups'

async function closePullRequest(number: number, body: string) {
	const payload = JSON.stringify({
		action: 'closed',
		repository: { full_name: REPO },
		pull_request: {
			number,
			title: `Ask once, take ${number}`,
			html_url: `https://github.com/${REPO}/pull/${number}`,
			state: 'closed',
			body,
			author_association: 'OWNER',
			updated_at: new Date().toISOString(),
			closed_at: new Date().toISOString(),
			merged_at: new Date().toISOString(),
			merge_commit_sha: 'a'.repeat(40),
		},
	})
	const signature = createHmac('sha256', FAUX_WEBHOOK_SECRET)
		.update(payload)
		.digest('hex')
	const response = await fetch(`${ORIGIN}/api/public/github/webhook`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-github-event': 'pull_request',
			'x-github-delivery': randomUUID(),
			'x-hub-signature-256': `sha256=${signature}`,
		},
		body: payload,
	})
	expect(response.status).toBe(200)
	const room = await sharedRoom(`project:${PROJECT}`)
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
		expect([200, 201, 409]).toContain(project.status)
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
		const line = await closePullRequest(31, '- [ ] Tick the dashboard')
		expect(line).toMatchObject({
			author: 'github',
			github: { action: 'merged' },
		})
		const thread = await eventually(async () =>
			(await threads()).threads.find((one) => one.root.id === line.id)
		)
		expect(thread).toMatchObject({
			place: `project:${PROJECT}`,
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

	it('wakes nobody when nothing new was parked', async () => {
		const line = await closePullRequest(32, 'Nothing left to do.')
		await new Promise((resolve) => setTimeout(resolve, 1000))
		expect(
			(await threads()).threads.some((one) => one.root.id === line.id)
		).toBe(false)
	})
})
