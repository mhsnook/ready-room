import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { CrewMessageType } from '../../shared/crew'
import {
	closeDmThread,
	dmThreadFrom,
	dmThreadRow,
	dmThreadRows,
	dmThreadText,
	insertDmThread,
	openThreadsText,
	takeSeed,
	type DmThreadRow,
} from './dm-threads'
import type { Sql } from './paintings'

function room() {
	const db = new DatabaseSync(':memory:')
	db.exec(`
		create table dm_thread (
			root text primary key, agent text not null, kind text not null,
			project text, source text, started_by text not null, at text not null,
			seeded integer not null default 0, closed_at text, closed_by text
		);
	`)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	return sql
}

const thread = (
	root: string,
	at: string
): Omit<DmThreadRow, 'seeded' | 'closed_at' | 'closed_by'> => ({
	root,
	agent: 'product-2',
	kind: 'project',
	project: 'sunlo',
	source: `src-${root}`,
	started_by: 'admin:u',
	at,
})

const message = (
	id: string,
	body: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: '2026-12-02T12:00:00.000Z',
	author: 'admin:u',
	authorName: 'Ada',
	body,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'room:product-2',
	corrected: null,
	receipt: false,
	parent: null,
	thread: null,
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

describe('the thread store', () => {
	it('lists open threads, those closed lately and those it is told to keep, newest first', () => {
		const sql = room()
		insertDmThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertDmThread(sql, thread('b', '2026-12-02T10:00:00Z'))
		insertDmThread(sql, thread('c', '2026-11-01T10:00:00Z'))
		closeDmThread(sql, 'c', 'admin:u', '2026-11-02T10:00:00Z')
		expect(
			dmThreadRows(sql, 'product-2', '2026-11-20T00:00:00Z').map((r) => r.root)
		).toEqual(['b', 'a'])
		expect(
			dmThreadRows(sql, 'product-2', '2026-11-01T00:00:00Z').map((r) => r.root)
		).toEqual(['b', 'a', 'c'])
		expect(dmThreadRows(sql, 'product-1', '2026-11-01T00:00:00Z')).toEqual([])
		expect(
			dmThreadRows(sql, 'product-2', '2026-11-20T00:00:00Z', ['c']).map(
				(r) => r.root
			)
		).toEqual(['b', 'a', 'c'])
	})

	it('closes a thread once, and finds the thread a message went to', () => {
		const sql = room()
		insertDmThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		expect(closeDmThread(sql, 'a', 'admin:u', '2026-12-02T10:00:00Z')).toBe(
			true
		)
		expect(closeDmThread(sql, 'a', 'admin:u', '2026-12-03T10:00:00Z')).toBe(
			false
		)
		expect(dmThreadRow(sql, 'a')?.closed_at).toBe('2026-12-02T10:00:00Z')
		expect(dmThreadFrom(sql, 'product-2', 'src-a')?.root).toBe('a')
		expect(dmThreadFrom(sql, 'product-1', 'src-a')).toBeNull()
	})

	it('gives where the thread began to its first run only', () => {
		const sql = room()
		insertDmThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		expect(takeSeed(sql, 'a')).toBe(true)
		expect(takeSeed(sql, 'a')).toBe(false)
	})
})

describe("a thread's briefing", () => {
	const row: DmThreadRow = {
		...thread('a', '2026-12-01T10:00:00Z'),
		seeded: 0,
		closed_at: null,
		closed_by: null,
	}

	it('says where the thread is, what it is about, and where it began', () => {
		const text = dmThreadText({
			thread: row,
			root: message('a', 'Designs for the streak screen'),
			sourceRoom: 'the Sunlo room',
			seed: [message('s', 'We need designs', { place: 'project:sunlo' })],
			unread: { since: false, messages: [] },
		})
		expect(text).toContain('from a message in the Sunlo room')
		expect(text).toContain('about the project `sunlo`')
		expect(text).toContain('[this thread](thread:product-2/a)')
		expect(text).toContain('## Where you were')
		expect(text).toContain('Ada: We need designs')
		expect(text).toContain('## This thread, latest messages\n\n(nothing new)')
	})

	it('leaves "Where you were" out after the first run', () => {
		const text = dmThreadText({
			thread: { ...row, kind: 'compose', project: null },
			root: message('a', 'Plan the epic'),
			sourceRoom: null,
			seed: null,
			unread: { since: true, messages: [message('r', 'And the second?')] },
		})
		expect(text).not.toContain('Where you were')
		expect(text).not.toContain('about the project')
		expect(text).toContain('## This thread since your last run')
		expect(text).toContain('Ada: And the second?')
	})

	it("lists only the open threads for the agent's own room, by title", () => {
		expect(
			openThreadsText([
				{ row, root: message('a', 'Designs for the streak screen\nmore') },
				{
					row: { ...row, root: 'b', closed_at: '2026-12-02T00:00:00Z' },
					root: message('b', 'Closed one'),
				},
			])
		).toBe(
			[
				'## Your threads',
				'The admin keeps these threads open with you in your own room. Each is a conversation of its own, and what is said there stays there.',
				'- [Designs for the streak screen more](thread:product-2/a), since 2026-12-01 10:00 UTC, about `sunlo`',
			].join('\n\n')
		)
		expect(openThreadsText([])).toBeNull()
	})
})
