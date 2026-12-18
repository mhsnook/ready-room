import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { CardSchema } from '../../shared/crew'
import { olderThan, RETIRED } from '../../shared/weekly'
import type { Sql } from './paintings'
import {
	answerOlderBriefs,
	briefDue,
	readStatusLines,
	waitingBriefs,
	writeStatusLine,
} from './weekly'

const weekly = { briefAt: null, meetingAt: null, timezone: 'America/New_York' }

describe('briefDue', () => {
	it('is due at 04:00 on Sunday in the admin’s time zone', () => {
		// Sunday Oct 25 2026, 04:00 in New York (EDT, UTC-4).
		expect(briefDue(new Date('2026-10-25T08:00:00Z'), weekly)).toBe(true)
	})

	it('follows daylight saving: 04:00 EST is 09:00 UTC', () => {
		// Sunday Nov 8 2026, after the switch to EST (UTC-5).
		expect(briefDue(new Date('2026-11-08T08:00:00Z'), weekly)).toBe(false)
		expect(briefDue(new Date('2026-11-08T09:00:00Z'), weekly)).toBe(true)
	})

	it('uses the zone the admin set, such as Kolkata', () => {
		const kolkata = { ...weekly, timezone: 'Asia/Kolkata' }
		// The hourly cron runs at :00 UTC, which is :30 in Kolkata, so the run
		// in the 04:00 hour there is Saturday 23:00 UTC (04:30 IST).
		expect(briefDue(new Date('2026-10-24T23:00:00Z'), kolkata)).toBe(true)
	})

	it('is not due at other hours, or twice in one Sunday', () => {
		expect(briefDue(new Date('2026-10-25T09:00:00Z'), weekly)).toBe(false)
		expect(
			briefDue(new Date('2026-10-25T08:00:00Z'), {
				...weekly,
				briefAt: '2026-10-25T08:00:05Z',
			})
		).toBe(false)
	})
})

// The room's own DDL for these tables, read from room.ts so a test never
// runs against a copy that drifted.
function weeklyRoom() {
	const source = readFileSync('worker/crew/room.ts', 'utf8')
	const table = (name: string) =>
		new RegExp(
			`create table if not exists ${name} \\([\\s\\S]*?\\n\\t\\t\\t\\);`
		).exec(source)?.[0] ?? ''
	const db = new DatabaseSync(':memory:')
	db.exec(['message', 'status_line'].map(table).join('\n'))
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	const card = (
		id: string,
		at: string,
		kind: string,
		answer?: string,
		place = 'ready'
	) =>
		sql`
			insert into message (id, at, author, author_name, body, card, answer, place)
			values (${id}, ${at}, 'command-1', 'Janeway', 'text',
				${JSON.stringify({ kind, title: id, actions: [], ref: null })},
				${answer ?? null}, ${place})`
	return { sql, card }
}

describe('the briefs waiting on the admin', () => {
	it('retires only the older briefs and reports that still wait', () => {
		const { sql, card } = weeklyRoom()
		card('b1', '2026-11-01T04:00:00Z', 'brief')
		card('r1', '2026-11-01T09:00:00Z', 'report')
		card('k1', '2026-11-02T04:00:00Z', 'know')
		card('b2', '2026-11-08T04:00:00Z', 'brief', '{"actionId":"dismiss"}')
		card('b3', '2026-11-15T04:00:00Z', 'brief')
		card('b4', '2026-11-22T04:00:00Z', 'brief')
		expect(waitingBriefs(sql).map((brief) => brief.id)).toEqual([
			'b1',
			'r1',
			'b3',
			'b4',
		])
		const answer = {
			actionId: RETIRED.id,
			label: RETIRED.label,
			by: 'Janeway',
			at: '2026-11-22T04:00:00Z',
		}
		expect(answerOlderBriefs(sql, '2026-11-22T04:00:00Z', answer)).toEqual([
			'b1',
			'r1',
			'b3',
		])
		expect(waitingBriefs(sql).map((brief) => brief.id)).toEqual(['b4'])
		const kept = sql<{ id: string; answer: string | null }>`
			select id, answer from message where id in ('b2', 'k1') order by id`
		expect(kept).toEqual([
			{ id: 'b2', answer: '{"actionId":"dismiss"}' },
			{ id: 'k1', answer: null },
		])
		// Old cards keep parsing: the answer is the shape every answer has.
		expect(
			JSON.parse(
				sql<{ answer: string }>`select answer from message where id = 'b1'`[0]
					.answer
			)
		).toEqual(answer)
	})
})

describe("a brief's part from when briefs had one in each project's room", () => {
	it('still loads as a brief card, and a newer brief retires it', () => {
		const { sql, card } = weeklyRoom()
		card('part', '2026-11-15T04:00:00Z', 'brief', undefined, 'project:sunlo')
		const stored = sql<{ card: string }>`
			select card from message where id = 'part'`[0]
		expect(CardSchema.parse(JSON.parse(stored.card)).kind).toBe('brief')
		expect(
			answerOlderBriefs(sql, '2026-11-22T04:00:00Z', {
				actionId: RETIRED.id,
				label: RETIRED.label,
				by: 'Janeway',
				at: '2026-11-22T04:00:00Z',
			})
		).toEqual(['part'])
	})
})

describe('status lines', () => {
	it('keeps one line an agent, the latest', () => {
		const { sql } = weeklyRoom()
		writeStatusLine(sql, 'product-1', 'First', '2026-11-01T00:00:00Z')
		writeStatusLine(sql, 'product-1', 'Second', '2026-11-02T00:00:00Z')
		writeStatusLine(sql, 'command-2', 'Data', '2026-11-03T00:00:00Z')
		const lines = readStatusLines(sql)
		expect(lines.get('product-1')).toEqual({
			text: 'Second',
			at: '2026-11-02T00:00:00Z',
		})
		expect(lines.size).toBe(2)
	})
})

describe('olderThan', () => {
	const briefAt = '2026-11-22T04:00:00Z'
	it('keeps what was posted with the current brief', () => {
		expect(olderThan('2026-11-22T09:00:00Z', briefAt)).toBe(briefAt)
		expect(olderThan(briefAt, briefAt)).toBe(briefAt)
	})

	it('reaches back from a card older than the current brief', () => {
		expect(olderThan('2026-11-15T04:00:00Z', briefAt)).toBe(
			'2026-11-15T04:00:00Z'
		)
		expect(olderThan('2026-11-15T04:00:00Z', null)).toBe('2026-11-15T04:00:00Z')
	})
})
