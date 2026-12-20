import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { projectPlace } from '../shared/crew'
import { PARK_AND_MOVE_ON } from '../shared/rituals'
import {
	agentRoom,
	eventually,
	faux,
	postWebhook,
	request,
	sharedRoom,
	threads,
} from './crew'

// A closed pull request's follow-ups go in a thread under its line in the
// project's room (#114).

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

	it('is the only thread a line can have', async () => {
		const line = await mergePullRequest(32, '')
		const started = await request('/crew/threads', {
			body: {
				place: projectPlace(PROJECT),
				start: { from: 'message', messageId: line.id },
			},
		})
		expect(started.status).toBe(409)
	})
})
