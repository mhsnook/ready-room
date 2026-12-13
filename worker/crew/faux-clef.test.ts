import { describe, expect, it } from 'vitest'
import type { CrewKey } from '../../shared/crew'
import { readClefReply } from './clef'
import { fauxClefReply } from './faux-clef'

const active: Array<CrewKey> = ['command-1', 'product-1', 'product-2']
const read = (text: string, lastSpeaker: CrewKey | null = null) =>
	readClefReply(fauxClefReply(text), active, false, lastSpeaker)

describe('the scripted Clef', () => {
	it('answers each kind as Clef would', () => {
		expect(read('Ship it?\nclef route product-2')).toMatchObject({
			kind: 'route',
			agents: ['product-2'],
		})
		expect(read('clef reply', 'product-1')).toMatchObject({
			kind: 'reply',
			agents: ['product-1'],
		})
		expect(read('clef everyone command-1 product-2')).toMatchObject({
			kind: 'everyone',
			agents: ['command-1', 'product-2'],
		})
		expect(read('A note.\nclef room')).toMatchObject({ kind: 'room' })
	})

	it('leaves a message with no line for it in the room', () => {
		expect(read('Plan the onboarding.')).toMatchObject({
			kind: 'room',
			agents: [],
		})
		expect(read('we could clef route product-2 later')).toMatchObject({
			kind: 'room',
		})
	})
})
