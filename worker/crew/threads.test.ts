import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { routesThroughClef, type CrewMessageType } from '../../shared/crew'
import type { Sql } from './paintings'
import { addThreadItems } from './parked'
import { columnsOf } from './github-log.fixture'
import { roomTable } from './rituals.fixture'
import {
	addMember,
	addThreadBriefs,
	briefOf,
	briefText,
	insertThread,
	lifeOf,
	openThreadRows,
	openThreadsText,
	projectRoomOf,
	saveThread,
	threadMembers,
	threadRow,
	shownThreadRows,
	threadText,
	type ThreadBriefColumns,
	type ThreadRow,
} from './threads'

// The room's own DDL for the thread tables, migrated, so a test never runs
// against a copy that drifted.
function room(
	tables = ['thread', 'thread_member', 'message', 'todo', 'parked_item'],
	seed: (sql: Sql) => void = () => {}
) {
	const db = new DatabaseSync(':memory:')
	db.exec(tables.map(roomTable).join('\n'))
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	seed(sql)
	addThreadBriefs(sql, columnsOf(sql))
	// addGithubLines adds it in the room.
	sql`alter table message add column github text`
	addThreadItems(sql, columnsOf(sql))
	return sql
}

const thread = (
	root: string,
	at: string,
	extra: Partial<ThreadRow> = {}
): Omit<ThreadRow, 'closed_at' | 'closed_by' | ThreadBriefColumns> => ({
	root,
	place: 'room:product-2',
	agent: 'product-2',
	kind: 'project',
	project: 'sunlo',
	source: `src-${root}`,
	started_by: 'admin:u',
	at,
	...extra,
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
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

const roots = (rows: Array<ThreadRow>) => rows.map((row) => row.root)

const close = (sql: Sql, root: string, at: string) => {
	const row = threadRow(sql, root)!
	return saveThread(sql, row, {
		...lifeOf(sql, row),
		closedAt: at,
		closedBy: 'admin:u',
	})
}

describe('the thread store', () => {
	it('lists every thread: open, closed lately, or kept, newest first', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertThread(sql, thread('b', '2026-12-02T10:00:00Z'))
		insertThread(sql, thread('c', '2026-11-01T10:00:00Z'))
		close(sql, 'c', '2026-11-02T10:00:00Z')
		const list = (since: string, keep?: Array<string>) =>
			roots(shownThreadRows(sql, since, keep))
		expect(list('2026-11-20T00:00:00Z')).toEqual(['b', 'a'])
		expect(list('2026-11-01T00:00:00Z')).toEqual(['b', 'a', 'c'])
		expect(list('2026-11-20T00:00:00Z', ['c'])).toEqual(['b', 'a', 'c'])
	})

	it("lists an agent's open threads with the admin for its memory", () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertThread(sql, thread('b', '2026-12-02T10:00:00Z'))
		close(sql, 'a', '2026-12-03T10:00:00Z')
		expect(roots(openThreadRows(sql, 'product-2'))).toEqual(['b'])
	})

	it('starts a thread with no title and an empty brief, and saves what step returns', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		const row = threadRow(sql, 'a')!
		const empty = {
			context: null,
			goal: null,
			finishedWhen: [],
			adminTodos: [],
			learnings: [],
			outcome: null,
		}
		expect(briefOf(row)).toEqual(empty)
		expect(lifeOf(sql, row)).toEqual({
			closedAt: null,
			closedBy: null,
			title: null,
			brief: empty,
			wrapUp: null,
			lists: { leftovers: [], pullRequest: [] },
		})
		const life = {
			wrapUp: null,
			lists: { leftovers: [], pullRequest: [] },
			closedAt: '2026-12-02T10:00:00Z',
			closedBy: 'admin:u',
			title: 'Streak screen',
			brief: {
				...empty,
				goal: 'Ship it',
				finishedWhen: [{ text: 'Designs approved', done: true }],
				learnings: [
					{
						text: 'Ask for two layouts',
						by: 'product-2',
						target: { agent: 'product-2' as const },
						keep: true,
					},
				],
			},
		}
		expect(saveThread(sql, row, life)).toEqual(threadRow(sql, 'a'))
		expect(lifeOf(sql, threadRow(sql, 'a')!)).toEqual(life)
	})

	it('reads the latest wrap-up card that waits in the thread, with its leftovers', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		const leftovers = [
			{ text: 'Announce it', to: { agent: 'product-1', as: 'todo' } },
			{ text: 'Old palette', to: { dropped: true } },
		]
		const card = (id: string, at: string, answer: string | null) => sql`
			insert into message (id, at, author, author_name, body, card, answer, place, parent, receipt)
			values (${id}, ${at}, 'product-2', 'Keiko', '', ${JSON.stringify({ kind: 'wrap-up', title: null, actions: [], ref: null, wrapUp: { finishedWhen: [], learnings: [], leftovers } })}, ${answer}, 'thread:a', 'a', 0)`
		card('w1', '2026-12-01T11:00:00Z', null)
		card('w2', '2026-12-01T12:00:00Z', '{}')
		expect(lifeOf(sql, threadRow(sql, 'a')!)).toMatchObject({
			wrapUp: { id: 'w1', by: 'product-2' },
			lists: { leftovers },
		})
		sql`update message set answer = '{}' where id = 'w1'`
		expect(lifeOf(sql, threadRow(sql, 'a')!)).toMatchObject({
			wrapUp: null,
			lists: { leftovers: [], pullRequest: [] },
		})
	})

	it('starts a thread with its agent as member, or with nobody, and adds each agent once', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertThread(sql, thread('b', '2026-12-01T10:00:00Z', { agent: null }))
		expect(threadMembers(sql, 'a')).toEqual(['product-2'])
		expect(threadMembers(sql, 'b')).toEqual([])
		expect(addMember(sql, 'b', 'command-1', '2026-12-01T11:00:00Z')).toBe(true)
		expect(addMember(sql, 'b', 'product-1', '2026-12-01T12:00:00Z')).toBe(true)
		expect(addMember(sql, 'b', 'command-1', '2026-12-01T13:00:00Z')).toBe(false)
		expect(threadMembers(sql, 'b')).toEqual(['command-1', 'product-1'])
		addMember(sql, 'b', 'product-2', '2026-12-01T14:00:00Z')
		addMember(sql, 'b', 'command-2', '2026-12-01T14:00:00Z')
		expect(threadMembers(sql, 'b').slice(2)).toEqual(['command-2', 'product-2'])
	})

	it('lists a thread in the open threads of every agent in it', () => {
		const sql = room()
		insertThread(
			sql,
			thread('a', '2026-12-01T10:00:00Z', { agent: null, place: 'ready' })
		)
		addMember(sql, 'a', 'command-1', '2026-12-01T11:00:00Z')
		addMember(sql, 'a', 'product-2', '2026-12-01T12:00:00Z')
		expect(roots(openThreadRows(sql, 'command-1'))).toEqual(['a'])
		expect(roots(openThreadRows(sql, 'product-2'))).toEqual(['a'])
		expect(roots(openThreadRows(sql, 'product-1'))).toEqual([])
	})

	it("is in a project's room only when it lives there, whatever project it is about", () => {
		expect(projectRoomOf(thread('a', '2026-12-01T10:00:00Z'))).toBeNull()
		expect(
			projectRoomOf(
				thread('b', '2026-12-01T10:00:00Z', { place: 'project:sunlo' })
			)
		).toBe('sunlo')
	})

	it("routes the admin's messages through CLEF in a thread with no one agent", () => {
		expect(routesThroughClef({ agent: null })).toBe(true)
		expect(routesThroughClef({ agent: 'command-1' })).toBe(false)
	})
})

describe('addThreadBriefs', () => {
	it('gives every thread an empty brief and to-dos a thread, and runs again safely', () => {
		const sql = room(['thread', 'todo', 'message', 'parked_item'], (sql) => {
			sql`
				insert into thread (root, place, agent, kind, started_by, at, closed_at)
				values ('a', 'room:product-2', 'product-2', 'compose', 'admin:u',
					'2026-12-01T10:00:00Z', null),
					('b', 'ready', null, 'compose', 'admin:u',
					'2026-12-01T11:00:00Z', '2026-12-02T10:00:00Z')`
			sql`insert into todo (agent, text, at) values ('product-2', 'Draft it', 'x')`
		})
		addThreadBriefs(sql, columnsOf(sql))
		const rows = sql<ThreadRow>`select * from thread order by root`
		expect(
			rows.map((row) => ({
				closedAt: row.closed_at,
				closedBy: row.closed_by,
				title: row.title,
				brief: briefOf(row).goal,
			}))
		).toEqual([
			{ closedAt: null, closedBy: null, title: null, brief: null },
			{
				closedAt: '2026-12-02T10:00:00Z',
				closedBy: null,
				title: null,
				brief: null,
			},
		])
		expect(rows.map((row) => briefOf(row).finishedWhen)).toEqual([[], []])
		expect(sql`select thread from todo`).toEqual([{ thread: null }])
	})
})

describe("a thread's briefing", () => {
	const row: ThreadRow = {
		...thread('a', '2026-12-01T10:00:00Z'),
		closed_at: null,
		closed_by: null,
		title: null,
		context: null,
		goal: null,
		finished_when: '[]',
		admin_todos: '[]',
		learnings: '[]',
		outcome: null,
	}
	const alone = {
		agent: 'product-2',
		members: ['product-2'],
		items: [],
	} as const

	it('says where the thread is, what it is about, and where it began', () => {
		const text = threadText({
			thread: row,
			stage: 'opened',
			...alone,
			root: message('a', 'Designs for the streak screen'),
			room: 'your own room',
			sourceRoom: 'the Sunlo room',
			seed: [message('s', 'We need designs', { place: 'project:sunlo' })],
			unread: { since: false, messages: [] },
		})
		expect(text).toContain('from a message in the Sunlo room')
		expect(text).toContain('about the project `sunlo`')
		expect(text).toContain('[this thread](thread:a)')
		expect(text).toContain('## Where you were')
		expect(text).toContain('Ada: We need designs')
		expect(text).toContain('## This thread, latest messages\n\n(nothing new)')
	})

	it('gives its title, once it has one', () => {
		const text = (title: string | null) =>
			threadText({
				thread: { ...row, title },
				stage: 'opened',
				...alone,
				root: message('a', 'Designs for the streak screen'),
				room: 'your own room',
				sourceRoom: null,
				seed: null,
				unread: { since: true, messages: [] },
			})
		expect(text('Streak screen')).toContain('Its title is "Streak screen".')
		expect(text(null)).not.toContain('Its title is')
	})

	it('leaves "Where you were" out after the first run', () => {
		const text = threadText({
			thread: { ...row, kind: 'compose', project: null },
			stage: 'opened',
			...alone,
			root: message('a', 'Plan the epic'),
			room: 'the Ready Room',
			sourceRoom: null,
			seed: null,
			unread: { since: true, messages: [message('r', 'And the second?')] },
		})
		expect(text).not.toContain('Where you were')
		expect(text).not.toContain('about the project')
		expect(text).toContain('## This thread since your last run')
		expect(text).toContain('Ada: And the second?')
	})

	it('names the other agents in a thread, and who opened it', () => {
		const text = threadText({
			thread: { ...row, place: 'ready', agent: null, started_by: 'command-1' },
			stage: 'opened',
			agent: 'product-2',
			members: ['command-1', 'product-2', 'product-1'],
			items: [],
			root: message('a', 'Plan the epic'),
			room: 'the Ready Room',
			sourceRoom: null,
			seed: null,
			unread: { since: true, messages: [] },
		})
		expect(text).toContain('which Capt Janeway opened')
		expect(text).toContain('Capt Janeway and Miles are in it too')
		expect(text).not.toContain('Data and')
	})

	it('gives its stage and brief, or asks for one while it is empty', () => {
		expect(briefText(briefOf(row), 'opened')).toContain(
			'Its brief is empty. Once you see what the thread is for'
		)
		const text = briefText(
			{
				context: 'The streak screen is slow to read.',
				goal: 'Ship the new layout',
				finishedWhen: [
					{ text: 'Designs approved', done: true },
					{ text: 'Shipped', done: false },
				],
				adminTodos: [{ text: 'Pick a palette', done: false }],
				learnings: [
					{
						text: 'Ask for two layouts',
						by: 'product-2',
						target: { project: 'sunlo' },
						keep: false,
					},
				],
				outcome: null,
			},
			'under-way'
		)
		expect(text).toBe(
			[
				'## Its brief',
				'',
				"Its stage is Under way. You keep its brief with edit_thread_brief, and the admin from the thread's gear:",
				'',
				'- Context: The streak screen is slow to read.',
				'- Goal: Ship the new layout',
				'- Finished when:',
				'  - [x] Designs approved',
				'  - [ ] Shipped',
				"- The admin's to-dos:",
				'  - [ ] Pick a palette',
				'- Learnings, which go where each points if the admin keeps them on a wrap-up card (propose_wrap_up) when the thread closes:',
				'  - Ask for two layouts (for the rules of sunlo, set aside)',
			].join('\n')
		)
	})

	it("lists the agent's open threads by title", () => {
		expect(
			openThreadsText([
				{ row, root: message('a', 'Designs for the streak screen\nmore') },
			])
		).toBe(
			[
				'## Your threads',
				'The admin keeps these threads open with you, each in the room it lives in. Each is a conversation of its own, and what is said there stays there.',
				'- [Designs for the streak screen more](thread:a), since 2026-12-01 10:00 UTC, about `sunlo`',
			].join('\n\n')
		)
		expect(
			openThreadsText([
				{ row: { ...row, title: 'Streak' }, root: message('a', 'Designs') },
			])
		).toContain('- [Streak](thread:a)')
		expect(openThreadsText([])).toBeNull()
	})
})
