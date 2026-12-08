import { describe, expect, it } from 'vitest'
import {
	DOCUMENT_MAX,
	documentHref,
	SITREP,
	SITREP_MAX,
	WEEKLY_PLAN,
	WEEKLY_PLAN_MAX,
} from '../../shared/crew'
import { checkSave } from './documents'

describe('checkSave', () => {
	it('saves from the current revision as the next one', () => {
		expect(
			checkSave({
				room: 'command-1',
				name: 'Roadmap',
				current: 3,
				base: 3,
				text: 'Plan',
			})
		).toEqual({ ok: true, revision: 4 })
	})

	it('writes revision 1 of a document nobody has written', () => {
		expect(
			checkSave({
				room: 'command-1',
				name: 'Roadmap',
				current: 0,
				base: 0,
				text: 'Plan',
			})
		).toEqual({ ok: true, revision: 1 })
	})

	it('refuses a save that started from an older revision', () => {
		const check = checkSave({
			room: 'command-1',
			name: 'Roadmap',
			current: 5,
			base: 4,
			text: 'Plan',
		})
		expect(check).toMatchObject({ ok: false, status: 409 })
		expect(!check.ok && check.error).toContain(
			'"Roadmap" is at revision 5, and this save started from revision 4'
		)
		expect(!check.ok && check.error).toContain('save again from revision 5')
	})

	it('refuses a save from a revision the document has not reached', () => {
		expect(
			checkSave({
				room: 'command-1',
				name: 'Roadmap',
				current: 2,
				base: 7,
				text: 'Plan',
			})
		).toMatchObject({ ok: false, status: 409 })
	})

	it('starts a new document only from revision 0', () => {
		expect(
			checkSave({
				room: 'command-1',
				name: 'Hiring plan',
				current: null,
				base: 0,
				text: 'Plan',
			})
		).toEqual({ ok: true, revision: 1 })
		expect(
			checkSave({
				room: 'command-1',
				name: 'Hiring plan',
				current: null,
				base: 2,
				text: 'Plan',
			})
		).toMatchObject({ ok: false, status: 404 })
	})

	it("holds the coach's weekly plan, and no other room's, to its cap", () => {
		const long = 'x'.repeat(WEEKLY_PLAN_MAX + 1)
		const save = (room: string) =>
			checkSave({ room, name: WEEKLY_PLAN, current: 1, base: 1, text: long })
		expect(save('command-1')).toMatchObject({ ok: false, status: 400 })
		expect(save('product-1')).toEqual({ ok: true, revision: 2 })
	})

	it('holds the Situation Report to its own, smaller cap', () => {
		const long = 'x'.repeat(SITREP_MAX + 1)
		expect(
			checkSave({
				room: 'command-1',
				name: SITREP,
				current: 1,
				base: 1,
				text: long,
			})
		).toMatchObject({ ok: false, status: 400 })
		expect(
			checkSave({
				room: 'command-1',
				name: 'Roadmap',
				current: 1,
				base: 1,
				text: long,
			})
		).toEqual({ ok: true, revision: 2 })
		expect(
			checkSave({
				room: 'command-1',
				name: 'Roadmap',
				current: 1,
				base: 1,
				text: 'x'.repeat(DOCUMENT_MAX + 1),
			})
		).toMatchObject({ ok: false, status: 400 })
	})
})

describe('document links', () => {
	it('writes a link target from a document id', () => {
		expect(documentHref(3)).toBe('doc:3')
	})
})
