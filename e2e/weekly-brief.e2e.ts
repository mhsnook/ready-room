import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { CrewMessageType } from '../shared/crew'
import {
	eventually,
	faux,
	request,
	sharedRoom,
	startThread,
	threads,
} from './crew'

const PROJECT = {
	key: 'e2e-brief',
	name: 'Briefed',
	repos: [],
	url: null,
	description: '',
}

const briefsIn = (messages: Array<CrewMessageType>, title: string) =>
	messages.filter(
		(message) => message.card?.kind === 'brief' && message.card.title === title
	)

beforeAll(async () => {
	expect((await request('/projects', { body: PROJECT })).status).toBe(200)
})
afterAll(async () => {
	await request(`/projects/${PROJECT.key}`, { method: 'DELETE' })
})

describe('the weekly brief', () => {
	it("is one post in the Ready Room, with nothing in a project's room", async () => {
		const title = `Week ${Date.now()}`
		const thread = await startThread(
			'command-1',
			[
				faux('write_brief', {
					title,
					body: 'Across projects.',
					projects: [{ project: PROJECT.key, body: 'A part.' }],
				}),
				faux('write_brief', {
					title,
					body: '### Briefed\nQuiet week.',
				}),
			].join('\n')
		)
		await eventually(async () =>
			((await threads()).replies[thread.root.id] ?? []).some(
				(reply) => reply.body === 'Done.'
			)
		)

		const ready = briefsIn((await sharedRoom('ready')).messages, title)
		expect(ready).toHaveLength(1)
		expect(ready[0].body).toContain('### Briefed\nQuiet week.')
		expect(ready[0].body).toContain(
			'**Briefed**\n- No repository, so nothing from GitHub.'
		)
		const project = await sharedRoom(`project:${PROJECT.key}`)
		expect(
			project.messages.filter((message) => message.card?.kind === 'brief')
		).toEqual([])
	})
})
