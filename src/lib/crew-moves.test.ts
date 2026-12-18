import { describe, expect, it } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import type { CrewMessageType } from '../../shared/crew'
import { agentRoomQuery, moveMessages, threadsQuery } from './crew'

const message = (
	id: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: '2026-12-13T09:00:00.000Z',
	author: 'command-1',
	authorName: 'Janeway',
	body: id,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'room:command-1',
	corrected: null,
	receipt: false,
	parent: null,
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

describe('moveMessages', () => {
	it("takes moved answers out of the room's timeline and into the thread", () => {
		const client = new QueryClient()
		const asked = message('asked', { author: 'admin:dev' })
		const answer = message('answer', { wokenBy: 'asked' })
		const other = message('other')
		client.setQueryData(agentRoomQuery('command-1').queryKey, {
			messages: [asked, answer, other],
			seenAt: null,
		})
		client.setQueryData(threadsQuery().queryKey, {
			threads: [],
			favours: [],
			replies: {},
		})
		moveMessages(client, {
			type: 'moved',
			from: 'room:command-1',
			messages: [{ ...answer, place: 'thread:asked', parent: 'asked' }],
		})
		expect(
			client
				.getQueryData(agentRoomQuery('command-1').queryKey)
				?.messages.map((one) => one.id)
		).toEqual(['asked', 'other'])
		expect(
			client
				.getQueryData(threadsQuery().queryKey)
				?.replies.asked?.map((one) => one.id)
		).toEqual(['answer'])
	})
})
