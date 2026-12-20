import { describe, expect, it } from 'vitest'
import {
	FOCUS_STANCE_MAX,
	FocusInputSchema,
	focusOf,
	unsetFocus,
} from '../../shared/focus'
import { focusText, toFocus, type BriefedFocusType } from './focus'

const focus = (over: Partial<BriefedFocusType> = {}): BriefedFocusType => ({
	project: 'sunlo',
	name: 'Sunlo',
	state: 'active',
	stance: '',
	milestone: null,
	updatedAt: '2026-12-01T09:00:00Z',
	...over,
})

const parked = focus({
	project: 'tide',
	name: 'Tide',
	state: 'parked',
	stance:
		'Not today. Fix it if it is a security problem;\notherwise file an issue that will not go stale and close the thread.',
})

describe('focusOf', () => {
	it('reads a project with no row as active with no stance', () => {
		expect(focusOf([{ key: 'sunlo' }], [])).toEqual([unsetFocus('sunlo')])
	})

	it("follows the projects' order and drops rows for projects that are gone", () => {
		const rows = [
			focus({ project: 'gone' }),
			focus({ project: 'tide', state: 'parked' }),
		]
		expect(
			focusOf([{ key: 'sunlo' }, { key: 'tide' }], rows).map((row) => [
				row.project,
				row.state,
			])
		).toEqual([
			['sunlo', 'active'],
			['tide', 'parked'],
		])
	})
})

describe('FocusInputSchema', () => {
	it('reads an empty milestone as none and trims the stance', () => {
		expect(
			FocusInputSchema.parse({
				state: 'parked',
				stance: '  Security fixes only.  ',
				milestone: '  ',
			})
		).toEqual({
			state: 'parked',
			stance: 'Security fixes only.',
			milestone: null,
		})
	})

	it('refuses a stance past its cap, and an unknown state', () => {
		const stance = 'x'.repeat(FOCUS_STANCE_MAX + 1)
		expect(
			FocusInputSchema.safeParse({ state: 'active', stance, milestone: null })
				.success
		).toBe(false)
		expect(
			FocusInputSchema.safeParse({
				state: 'paused',
				stance: '',
				milestone: null,
			}).success
		).toBe(false)
	})
})

describe('toFocus', () => {
	it('reads a state it does not know as active', () => {
		expect(
			toFocus({
				project: 'sunlo',
				state: 'snoozed',
				stance: '',
				milestone: null,
				updated_at: '2026-12-01T09:00:00Z',
			}).state
		).toBe('active')
	})
})

describe('focusText', () => {
	it('says every project is active until the admin sets a focus', () => {
		expect(focusText([focus({ updatedAt: null })])).toBe(
			'## Focus: which projects the admin is working on now\n\nThe admin has not set a focus yet, so every project is active.'
		)
	})

	it('lists active and parked projects with each stance and milestone', () => {
		const text = focusText([
			focus({ milestone: 'MVP with agent DMs #4', stance: 'Ship it.' }),
			parked,
		])
		expect(text).toContain(
			'Active:\n- Sunlo (`sunlo`). Milestone: MVP with agent DMs #4. Stance: Ship it.'
		)
		expect(text).toContain(
			'Parked:\n- Tide (`tide`). Stance: Not today. Fix it if it is a security problem; otherwise file an issue that will not go stale and close the thread.'
		)
		expect(text).toContain('standing instruction for that project')
		expect(text).not.toContain('This run was woken')
	})

	it('says when a parked project has no stance', () => {
		expect(focusText([focus({ state: 'parked' })])).toContain(
			'Parked:\n- Sunlo (`sunlo`). No stance given.'
		)
		expect(focusText([focus()])).toContain('Parked:\n(none)')
	})

	it("tells a run woken in a parked project's room, first, what the stance says to do", () => {
		const text = focusText([focus(), parked], 'tide')
		const woken = text.indexOf(
			"This run was woken in Tide's room, and the admin has parked Tide. The admin's stance on it, which is your instruction here: Not today."
		)
		expect(woken).toBeGreaterThan(0)
		expect(woken).toBeLessThan(text.indexOf('Active:'))
		expect(text).toContain('waits until the admin makes Tide active again')
	})

	it('tells a run in a parked room with no stance to start nothing new', () => {
		expect(
			focusText([focus({ state: 'parked', stance: '' })], 'sunlo')
		).toContain(
			"This run was woken in Sunlo's room, and the admin has parked Sunlo without a stance. Answer what is asked, start no new work on Sunlo, and say that it is parked."
		)
	})

	it("gives a run in an active project's room that project's stance", () => {
		expect(
			focusText([focus({ stance: 'Tests first.' }), parked], 'sunlo')
		).toContain(
			"This run was woken in Sunlo's room. Sunlo is active, and the admin's stance on it, which is your instruction here: Tests first."
		)
		expect(focusText([focus(), parked], 'sunlo')).toContain(
			"This run was woken in Sunlo's room.\nAnswer about Sunlo only."
		)
	})

	it("tells a run in a project's room to answer about that project only", () => {
		const scope =
			"Answer about Sunlo only. Bring in another project only when the admin asks about it, or when something there blocks or decides Sunlo's work, and then in a line, not a section. Questions across projects belong in the Ready Room or your own room; when one plainly does, say so in a few words."
		for (const sunlo of [
			focus(),
			focus({ stance: 'Tests first.' }),
			focus({ state: 'parked' }),
			focus({ state: 'parked', stance: 'Security fixes only.' }),
		]) {
			const text = focusText([sunlo, parked], 'sunlo')
			expect(text).toContain(scope)
			expect(text.indexOf(scope)).toBeLessThan(text.indexOf('Active:'))
		}
		expect(focusText([focus({ updatedAt: null })], 'sunlo')).toBe(
			`## Focus: which projects the admin is working on now\n\nThis run was woken in Sunlo's room.\n${scope}\n\nThe admin has not set a focus yet, so every project is active.`
		)
	})

	it("gives a run outside a project's room no such rule", () => {
		expect(focusText([focus(), parked])).not.toContain('Answer about')
		expect(focusText([focus({ updatedAt: null })])).not.toContain(
			'Answer about'
		)
	})
})
