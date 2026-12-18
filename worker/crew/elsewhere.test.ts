import { describe, expect, it } from 'vitest'
import { ELSEWHERE_MAX, elsewhereText } from './elsewhere'

const at = (minute: number) =>
	`2026-12-02T10:${String(minute).padStart(2, '0')}:00.000Z`

describe('elsewhereText', () => {
	it('is null when the agent said nothing elsewhere', () => {
		expect(elsewhereText([{ name: 'The Ready Room', messages: [] }])).toBeNull()
	})

	it('lists the latest two messages of each place, oldest first', () => {
		const text = elsewhereText([
			{
				name: 'Your own room',
				messages: [
					{ id: 'm3', at: at(3), body: 'third' },
					{ id: 'm2', at: at(2), body: 'second' },
					{ id: 'm1', at: at(1), body: 'first' },
				],
			},
		])
		expect(text).toContain('Your own room:')
		expect(text).toContain('- [2026-12-02 10:02 UTC, msg:m2] second')
		expect(text).not.toContain('first')
		expect(text!.indexOf('second')).toBeLessThan(text!.indexOf('third'))
	})

	it('keeps to its cap however much was said', () => {
		const long = 'word '.repeat(400)
		const text = elsewhereText(
			Array.from({ length: 20 }, (_, index) => ({
				name: `Room ${index}`,
				messages: [
					{ id: 'm2', at: at(2), body: long },
					{ id: 'm1', at: at(1), body: long },
				],
			}))
		)!
		const blocks = text.split('\n\n').slice(2).join('\n\n')
		expect(blocks.length).toBeLessThanOrEqual(ELSEWHERE_MAX + 40)
		expect(text).toContain('Room 0:')
		expect(text).not.toContain('Room 19:')
	})
})
