import { describe, expect, it } from 'vitest'
import type { CrewKey } from '../../shared/crew'
import { readClefReply } from './clef'
import { fauxClefReply } from './faux-clef'

const active: Array<CrewKey> = ['command-1', 'product-1', 'product-2']
const read = async (text: string, lastSpeaker: CrewKey | null = null) =>
	readClefReply(await fauxClefReply(text), active, false, lastSpeaker)

describe('the scripted Clef', () => {
	it('answers each kind as Clef would', async () => {
		expect(await read('Ship it?\nclef route product-2')).toMatchObject({
			kind: 'route',
			agents: ['product-2'],
		})
		expect(await read('clef reply', 'product-1')).toMatchObject({
			kind: 'reply',
			agents: ['product-1'],
		})
		expect(await read('clef everyone command-1 product-2')).toMatchObject({
			kind: 'everyone',
			agents: ['command-1', 'product-2'],
		})
		expect(await read('A note.\nclef room')).toMatchObject({ kind: 'room' })
	})

	it('leaves a message with no line for it in the room', async () => {
		expect(await read('Plan the onboarding.')).toMatchObject({
			kind: 'room',
			agents: [],
		})
		expect(await read('we could clef route product-2 later')).toMatchObject({
			kind: 'room',
		})
	})
	it('fails, or takes its time, when a line says so', async () => {
		await expect(fauxClefReply('Hm.\nclef fail')).rejects.toThrow()
		const asked = Date.now()
		expect(await read('clef wait 50\nclef route product-2')).toMatchObject({
			agents: ['product-2'],
		})
		expect(Date.now() - asked).toBeGreaterThanOrEqual(45)
	})
})
