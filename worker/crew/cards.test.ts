import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { waitsOnAdmin, type CrewMessageType } from '../../shared/crew'
import {
	cardsAnswered,
	cardsWaiting,
	conversationOf,
	favourCardsForMemory,
	githubDraftsInRun,
	holdsFavour,
	openCardCounts,
} from './cards'
import type { Sql } from './paintings'
import {
	askedFavour,
	favourOf,
	favourRow,
	insertFavour,
	saveFavour,
	step as stepFavour,
} from './favours'
import {
	favourRun,
	MAIN_RUN,
	placeForRun,
	sharedRun,
	threadRun,
	type RunKey,
} from './runs'
import { insertThread } from './threads'

const ROOT = 'mhw1-root'
const SINCE = '2026-12-01T00:00:00.000Z'

const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id)

const counts = (sql: Sql) => openCardCounts(sql, ['ready', 'project:sunlo'])

// The room's own DDL for a table, read from room.ts so a test never runs
// against a copy that drifted.
const table = (source: string, name: string) =>
	new RegExp(
		`create table if not exists ${name} \\([\\s\\S]*?\\n\\t\\t\\t\\);`
	).exec(source)?.[0] ?? ''

// The tables cards live in, with the column a migration added.
function cardsRoom() {
	const source = readFileSync('worker/crew/room.ts', 'utf8')
	const db = new DatabaseSync(':memory:')
	db.exec(
		['message', 'thread', 'thread_member', 'favour']
			.map((name) => table(source, name))
			.join('\n')
	)
	db.exec('alter table message add column run text')
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	insertThread(sql, {
		root: ROOT,
		place: 'room:product-2',
		agent: 'product-2',
		kind: 'compose',
		project: null,
		source: null,
		started_by: 'admin:u',
		at: '2026-12-01T09:00:00.000Z',
	})
	let minute = 0
	// A card as bringToAdmin writes it: where its run is talking.
	const card = (
		id: string,
		run: RunKey,
		extra: Record<string, unknown> = {},
		answer: string | null = null
	) => {
		const at = placeForRun('product-2', run)
		minute += 1
		sql`
			insert into message (id, at, author, author_name, body, card, answer, place, parent, run)
			values (${id}, ${`2026-12-01T10:${String(minute).padStart(2, '0')}:00.000Z`},
				'product-2', 'Keiko', 'text',
				${JSON.stringify({
					kind: 'decide',
					title: id,
					actions: [{ id: 'yes', label: 'Yes' }],
					ref: null,
					...extra,
				})},
				${answer}, ${at.place}, ${at.parent}, ${run})`
	}
	return { sql, card }
}

describe('a card brought from a thread', () => {
	it('waits in the thread, and counts with its room', () => {
		const { sql, card } = cardsRoom()
		card('in-room', MAIN_RUN)
		card('in-thread', threadRun(ROOT))
		const [row] = sql<{ place: string; parent: string }>`
			select place, parent from message where id = 'in-thread'`
		expect(row).toEqual({ place: `thread:${ROOT}`, parent: ROOT })
		expect(ids(cardsWaiting(sql, 'room:product-2'))).toEqual([
			'in-room',
			'in-thread',
		])
		expect(ids(cardsWaiting(sql, `thread:${ROOT}`))).toEqual(['in-thread'])
		expect(counts(sql)['room:product-2']).toBe(2)
		expect(counts(sql)['room:product-1']).toBe(0)
	})

	it("sends what becomes of it to the thread's conversation", () => {
		const { sql, card } = cardsRoom()
		card('sketches', threadRun(ROOT))
		expect(
			conversationOf(sql, { id: 'sketches', place: `thread:${ROOT}` })
		).toBe(threadRun(ROOT))
	})

	it('sends it to memory once the thread is closed, and still counts it', () => {
		const { sql, card } = cardsRoom()
		card('sketches', threadRun(ROOT))
		sql`update thread set closed_at = '2026-12-01T11:00:00.000Z' where root = ${ROOT}`
		expect(
			conversationOf(sql, { id: 'sketches', place: `thread:${ROOT}` })
		).toBe(MAIN_RUN)
		expect(counts(sql)['room:product-2']).toBe(1)
	})

	it('lists the answered ones with the room and in the thread', () => {
		const { sql, card } = cardsRoom()
		card('a1', MAIN_RUN, {}, '{"actionId":"yes"}')
		card('a2', threadRun(ROOT), {}, '{"actionId":"yes"}')
		expect(ids(cardsAnswered(sql, 'room:product-2'))).toEqual(['a2', 'a1'])
		expect(ids(cardsAnswered(sql, `thread:${ROOT}`))).toEqual(['a2'])
		expect(cardsWaiting(sql, 'room:product-2')).toEqual([])
	})
})

describe('a card a helper brings during a favour', () => {
	it('waits in the favour, counts in its room, and its answer follows the favour', () => {
		const { sql, card } = cardsRoom()
		sql`
			insert into message (id, at, author, author_name, body, place)
			values ('favour', '2026-12-01T09:30:00.000Z', 'command-1', 'Janeway',
				'One number, please', 'room:command-1')`
		insertFavour(
			sql,
			{
				root: 'favour',
				place: 'room:command-1',
				parent: null,
				asker: 'command-1',
				asker_run: MAIN_RUN,
				helper: 'product-2',
				at: '2026-12-01T09:30:00.000Z',
			},
			askedFavour(false)
		)
		card('helped', favourRun('favour'))
		const [row] = sql<{ place: string; parent: string }>`
			select place, parent from message where id = 'helped'`
		expect(row).toEqual({ place: 'thread:favour', parent: 'favour' })
		expect(counts(sql)['room:command-1']).toBe(1)
		expect(counts(sql)['room:product-2']).toBe(0)
		expect(conversationOf(sql, { id: 'helped', place: 'thread:favour' })).toBe(
			favourRun('favour')
		)
		expect(favourCardsForMemory(sql, 'product-2', SINCE)).toEqual([])
		const closed = stepFavour(askedFavour(false), { type: 'adminClose' })
		if (closed.ok) {
			saveFavour(
				sql,
				favourRow(sql, 'favour')!,
				closed.favour,
				'2026-12-01T11:00:00.000Z'
			)
		}
		expect(conversationOf(sql, { id: 'helped', place: 'thread:favour' })).toBe(
			MAIN_RUN
		)
		// So the helper's `memory` lists it, to match the answer it hears.
		expect(ids(favourCardsForMemory(sql, 'product-2', SINCE))).toEqual([
			'helped',
		])
		expect(favourCardsForMemory(sql, 'command-1', SINCE)).toEqual([])
		sql`update message set answer = '{"actionId":"yes"}' where id = 'helped'`
		expect(ids(favourCardsForMemory(sql, 'product-2', SINCE))).toEqual([
			'helped',
		])
		expect(
			favourCardsForMemory(sql, 'product-2', '2026-12-02T00:00:00.000Z')
		).toEqual([])
	})
})

describe('a card a helper brought, on the asker’s turn', () => {
	it('is answered to the helper’s memory, which lists it, until the turn is the helper’s again', () => {
		const { sql, card } = cardsRoom()
		insertFavour(
			sql,
			{
				root: 'favour',
				place: 'room:command-1',
				parent: null,
				asker: 'command-1',
				asker_run: MAIN_RUN,
				helper: 'product-2',
				at: '2026-12-01T09:30:00.000Z',
			},
			askedFavour(false)
		)
		card('helped', favourRun('favour'))
		const heard = () =>
			conversationOf(sql, { id: 'helped', place: 'thread:favour' })
		const turnTo = (turn: 'asker' | 'helper') => {
			const row = favourRow(sql, 'favour')!
			saveFavour(sql, row, { ...favourOf(row), turn }, row.at)
		}
		turnTo('asker')
		expect(heard()).toBe(MAIN_RUN)
		expect(ids(favourCardsForMemory(sql, 'product-2', SINCE))).toEqual([
			'helped',
		])
		turnTo('helper')
		expect(heard()).toBe(favourRun('favour'))
		expect(favourCardsForMemory(sql, 'product-2', SINCE)).toEqual([])
	})
})

describe('a card that ends a favour’s wait', () => {
	const held = (
		extra: Record<string, unknown>,
		turn: 'asker' | 'helper',
		run: RunKey = favourRun('favour')
	) => {
		const { sql, card } = cardsRoom()
		insertFavour(
			sql,
			{
				root: 'favour',
				place: 'room:command-1',
				parent: null,
				asker: 'command-1',
				asker_run: MAIN_RUN,
				helper: 'product-2',
				at: '2026-12-01T09:30:00.000Z',
			},
			{ ...askedFavour(false), turn }
		)
		card('c', run, extra)
		const [row] = sql<{ place: string; card: string }>`
			select place, card from message where id = 'c'`
		return holdsFavour(sql, {
			id: 'c',
			place: row.place,
			card: JSON.parse(row.card) as CrewMessageType['card'],
			answer: null,
		} as CrewMessageType)
	}

	it('is one that waits on the admin, on the helper’s turn', () => {
		expect(held({}, 'helper')).toBe(true)
		expect(held(flow([step(1, 'approved'), step(2)]), 'helper')).toBe(true)
	})

	it('is not one that asks nothing, one on the asker’s turn, or one from elsewhere', () => {
		expect(held({ kind: 'know', actions: [] }, 'helper')).toBe(false)
		expect(held({}, 'asker')).toBe(false)
		expect(held({}, 'helper', MAIN_RUN)).toBe(false)
		expect(held({}, 'helper', threadRun(ROOT))).toBe(false)
	})
})

describe('a card brought from a shared room', () => {
	it("waits and counts in that room, not in the agent's", () => {
		const { sql, card } = cardsRoom()
		card('shared', sharedRun('project:sunlo'))
		const [row] = sql<{ place: string }>`
			select place from message where id = 'shared'`
		expect(row.place).toBe('project:sunlo')
		expect(counts(sql)).toMatchObject({
			'project:sunlo': 1,
			ready: 0,
			'room:product-2': 0,
		})
		expect(conversationOf(sql, { id: 'shared', place: 'project:sunlo' })).toBe(
			sharedRun('project:sunlo')
		)
	})
})

const step = (id: number, status?: 'approved') => ({
	id,
	label: String(id),
	idea: 'a screen',
	frame: 'phone',
	...(status ? { status } : {}),
})

const flow = (sketches: Array<ReturnType<typeof step>>) => ({
	kind: 'sketches',
	layout: 'flow',
	actions: [],
	sketches,
})

describe('which cards wait on the admin', () => {
	const cases: Array<[string, Record<string, unknown>, boolean]> = [
		['with actions', {}, true],
		['with nothing to answer', { kind: 'know', actions: [] }, false],
		[
			'that is a flow with a step not approved',
			flow([step(1, 'approved'), step(2)]),
			true,
		],
		[
			'that is a flow with every step approved',
			flow([step(1, 'approved')]),
			false,
		],
	]

	it.each(cases)(
		'counts a card %s the same in the room and in the app',
		(_name, extra, waits) => {
			const { sql, card } = cardsRoom()
			card('c', threadRun(ROOT), extra)
			expect(cardsWaiting(sql, `thread:${ROOT}`)).toHaveLength(waits ? 1 : 0)
			const [row] = sql<{ card: string }>`select card from message`
			const message = {
				card: JSON.parse(row.card) as CrewMessageType['card'],
				answer: null,
			} as CrewMessageType
			expect(waitsOnAdmin(message)).toBe(waits)
		}
	)
})

describe("a run's GitHub drafts", () => {
	it("count only the run's own, not an overlapping run's", () => {
		const { sql, card } = cardsRoom()
		card('main-draft', MAIN_RUN, { kind: 'github' })
		card('thread-draft', threadRun(ROOT), { kind: 'github' })
		card('thread-decide', threadRun(ROOT))
		expect(githubDraftsInRun(sql, 'product-2', MAIN_RUN, SINCE)).toBe(1)
		expect(githubDraftsInRun(sql, 'product-2', threadRun(ROOT), SINCE)).toBe(1)
		expect(
			githubDraftsInRun(sql, 'product-2', MAIN_RUN, '2026-12-02T00:00:00.000Z')
		).toBe(0)
	})
})
