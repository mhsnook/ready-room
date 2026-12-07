import { describe, expect, it } from 'vitest'
import {
	SITREP,
	WEEKLY_PLAN,
	type DocumentSummaryType,
} from '../../shared/crew'
import { CREW, roomDocuments } from './documents'

const doc = (
	room: DocumentSummaryType['room'],
	name: string
): DocumentSummaryType => ({
	id: name.length,
	room,
	name,
	revision: 1,
	byName: 'Janeway',
	at: '2026-10-28T07:01:00Z',
})

const sitrep = doc('command-1', SITREP)
const plan = doc('command-1', 'Business plan and status')
const roadmap = doc('product-1', 'Roadmap')
const all = [sitrep, plan, roadmap]

describe('roomDocuments', () => {
	it('gives a shared room the Situation Report alone', () => {
		expect(roomDocuments(CREW, all)).toEqual([sitrep])
	})

	it('pins the Situation Report first in the Command room', () => {
		expect(roomDocuments('command-1', all)).toEqual([sitrep, plan])
	})

	it('puts the Situation Report before another room’s own documents', () => {
		expect(roomDocuments('product-1', all)).toEqual([sitrep, roadmap])
	})

	it('leaves out a room that keeps nothing', () => {
		expect(roomDocuments('library-1', [roadmap])).toEqual([])
	})

	it("pins the first officer's weekly plan after the Situation Report everywhere", () => {
		const weekly = doc('command-1', WEEKLY_PLAN)
		const withPlan = [roadmap, weekly, plan, sitrep]
		expect(roomDocuments(CREW, withPlan)).toEqual([sitrep, weekly])
		expect(roomDocuments('product-1', withPlan)).toEqual([
			sitrep,
			weekly,
			roadmap,
		])
		expect(roomDocuments('command-1', withPlan)).toEqual([sitrep, weekly, plan])
	})

	it('pins no other room’s document of that name', () => {
		const other = doc('product-1', WEEKLY_PLAN)
		expect(roomDocuments(CREW, [other, sitrep])).toEqual([sitrep])
	})
})

describe("the handbook's documents", () => {
	const branches = doc('ready', 'How we name branches')

	it('leaves them out of every Documents list, which a section of their own holds', () => {
		expect(roomDocuments(CREW, [...all, branches])).toEqual([sitrep])
		expect(roomDocuments('product-1', [...all, branches])).toEqual([
			sitrep,
			roadmap,
		])
	})
})
