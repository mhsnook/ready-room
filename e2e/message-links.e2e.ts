import { describe, expect, it } from 'vitest'
import { postInThread, request, sayInShared, startThreadIn } from './crew'

const placeOf = async (id: string) => {
	const { status, text } = await request(`/crew/messages/${id}/place`)
	const place =
		status === 200 ? (JSON.parse(text) as { place: string }).place : null
	return { status, place }
}

describe('a msg: link', () => {
	it('finds the room or thread a message is in, and nothing for an unknown id', async () => {
		const inRoom = await sayInShared('ready', 'Where is the onboarding plan?')
		expect(await placeOf(inRoom.id)).toEqual({ status: 200, place: 'ready' })

		const { root } = await startThreadIn(
			'ready',
			{ from: 'compose' },
			'A plan for onboarding'
		)
		const reply = await postInThread(root.id, 'Linked from elsewhere')
		expect(await placeOf(reply.id)).toEqual({
			status: 200,
			place: `thread:${root.id}`,
		})

		expect((await placeOf('no-such-message')).status).toBe(404)
	})
})
