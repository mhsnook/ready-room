import { describe, expect, it } from 'vitest'
import { COACH_RITUAL } from '../../shared/weekly-plan'
import { defaultRituals, PARK_AND_MOVE_ON } from '../../shared/rituals'
import { ritualRoom } from './rituals.fixture'
import { boxesOf, parkBoxes, parkedItems } from './parked'
import {
	forgetProjectRituals,
	ritual,
	ritualChangeNote,
	rituals,
	ritualsFor,
	seedRituals,
	setRitual,
} from './rituals'

const AT = '2026-12-02T09:00:00Z'
const original = defaultRituals[0].prompt

const seeded = () => {
	const sql = ritualRoom()
	seedRituals(sql, AT)
	return sql
}

describe('rituals', () => {
	it('seeds each ritual in code once, following its prompt there', () => {
		const sql = seeded()
		seedRituals(sql, AT)
		expect(rituals(sql)).toEqual([
			{
				key: PARK_AND_MOVE_ON,
				name: 'Park and move on',
				trigger: 'pull_request.closed',
				agent: 'product-1',
				prompt: original,
				original,
				editedAt: null,
				enabled: true,
				project: null,
			},
			{
				key: COACH_RITUAL,
				name: 'Weekly meeting',
				trigger: 'meeting',
				agent: 'command-1',
				prompt: defaultRituals[1].prompt,
				original: defaultRituals[1].prompt,
				editedAt: null,
				enabled: true,
				project: null,
			},
		])
	})

	it("keeps the admin's prompt while it exists, and restores the original", () => {
		const sql = seeded()
		expect(
			setRitual(sql, PARK_AND_MOVE_ON, { prompt: 'Just list them.' }, AT)
		).toMatchObject({
			prompt: 'Just list them.',
			original,
			editedAt: AT,
		})
		// Seeding again keeps the admin's row.
		seedRituals(sql, AT)
		expect(ritual(sql, PARK_AND_MOVE_ON)?.prompt).toBe('Just list them.')
		expect(
			setRitual(sql, PARK_AND_MOVE_ON, { prompt: original }, AT)
		).toMatchObject({
			prompt: original,
			editedAt: null,
		})
	})

	it('runs for its trigger, while on, in every project or its own', () => {
		const sql = seeded()
		expect(ritualsFor(sql, 'pull_request.closed', 'sunlo')).toHaveLength(1)
		setRitual(sql, PARK_AND_MOVE_ON, { project: 'scenetest' }, AT)
		expect(ritualsFor(sql, 'pull_request.closed', 'sunlo')).toEqual([])
		expect(ritualsFor(sql, 'pull_request.closed', 'scenetest')).toHaveLength(1)
		setRitual(sql, PARK_AND_MOVE_ON, { enabled: false }, AT)
		expect(ritualsFor(sql, 'pull_request.closed', 'scenetest')).toEqual([])
	})

	it('answers null for a ritual it does not have', () => {
		expect(setRitual(seeded(), 'nope', { enabled: false }, AT)).toBeNull()
	})

	it('skips a row whose trigger or agent this code does not know', () => {
		const sql = seeded()
		sql`
			insert into ritual (key, name, trigger, agent, prompt, enabled, updated_at)
			values ('weekly', 'Weekly', 'schedule.weekly', 'product-1', 'x', 1, ${AT}),
				('gone', 'Gone', 'pull_request.closed', 'nobody', 'x', 1, ${AT})`
		expect(rituals(sql).map((one) => one.key)).toEqual([
			PARK_AND_MOVE_ON,
			COACH_RITUAL,
		])
	})

	it("tells the ritual's agent what the admin changed, in one line", () => {
		const sql = seeded()
		const before = ritual(sql, PARK_AND_MOVE_ON)!
		const after = setRitual(
			sql,
			PARK_AND_MOVE_ON,
			{ prompt: 'Short.', enabled: false, project: 'sunlo' },
			AT
		)!
		expect(ritualChangeNote(before, after, () => 'Sunlo')).toEqual({
			agent: 'product-1',
			what: 'rewrote its prompt, and turned it off, and made it run for Sunlo only on your ritual "Park and move on"',
		})
		expect(ritualChangeNote(after, after, () => 'Sunlo')).toBeNull()
	})

	it('forgets a removed project: its items go, and its ritual stops', () => {
		const sql = seeded()
		setRitual(sql, PARK_AND_MOVE_ON, { project: 'sunlo' }, AT)
		const pr = {
			project: 'sunlo',
			repo: 'mhsnook/sunlo',
			number: 3,
			title: 't',
			url: 'https://github.com/mhsnook/sunlo/pull/3',
			merged: true,
			body: '- [ ] a',
		}
		parkBoxes(sql, pr, boxesOf(pr, []), { agent: null, thread: null, at: AT })
		forgetProjectRituals(sql, 'sunlo')
		expect(parkedItems(sql)).toEqual([])
		expect(ritual(sql, PARK_AND_MOVE_ON)).toMatchObject({
			project: null,
			enabled: false,
		})
	})
})
