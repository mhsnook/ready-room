import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { CrewMessageType } from '../../shared/crew'
import type { Sql } from './paintings'
import {
	addMember,
	closeThreadRow,
	insertThread,
	openThreadRows,
	openThreadsText,
	planPost,
	replyCount,
	routesThroughClef,
	THREAD_REPLIES,
	threadMembers,
	threadRow,
	shownThreadRows,
	threadText,
	type ThreadRow,
} from './threads'

// The room's own DDL for the thread table, so a test never runs against a
// copy that drifted.
function room() {
	const source = readFileSync('worker/crew/room.ts', 'utf8')
	const ddl =
		/create table if not exists thread \([\s\S]*?\n\t\t\t\);/.exec(
			source
		)?.[0] ?? ''
	const messages =
		/create table if not exists message \([\s\S]*?\n\t\t\t\);/.exec(
			source
		)?.[0] ?? ''
	const members =
		/create table if not exists thread_member \([\s\S]*?\n\t\t\t\);/.exec(
			source
		)?.[0] ?? ''
	const db = new DatabaseSync(':memory:')
	db.exec(ddl)
	db.exec(members)
	db.exec(messages)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	return sql
}

const thread = (
	root: string,
	at: string,
	extra: Partial<ThreadRow> = {}
): Omit<ThreadRow, 'closed_at' | 'closed_by'> => ({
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

const favour = (root: string) =>
	thread(root, '2026-12-01T11:00:00Z', {
		place: 'room:command-1',
		agent: 'product-1',
		kind: 'favour',
		project: null,
		source: null,
		started_by: 'command-1',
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

const roots = (rows: Array<ThreadRow>) => rows.map((row) => row.root)

describe('the thread store', () => {
	it("counts a thread's replies, not the cards or receipts in it", () => {
		const sql = room()
		const post = (id: string, card: string | null, receipt = 0) =>
			sql`
				insert into message (id, at, author, author_name, body, card, place, parent, receipt)
				values (${id}, '2026-12-01T10:00:00Z', 'product-1', 'Miles', 'text',
					${card}, 'thread:f', 'f', ${receipt})`
		post('reply', null)
		post('card', '{"kind":"decide","title":"Which?","actions":[],"ref":null}')
		post('receipt', null, 1)
		expect(replyCount(sql, 'f')).toBe(1)
	})

	it('lists every thread of both kinds: open, closed lately, or kept, newest first', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertThread(sql, thread('b', '2026-12-02T10:00:00Z'))
		insertThread(sql, thread('c', '2026-11-01T10:00:00Z'))
		insertThread(sql, { ...favour('f'), place: 'room:product-2' })
		closeThreadRow(sql, 'c', 'admin:u', '2026-11-02T10:00:00Z')
		const list = (since: string, keep?: Array<string>) =>
			roots(shownThreadRows(sql, since, keep))
		expect(list('2026-11-20T00:00:00Z')).toEqual(['b', 'f', 'a'])
		expect(list('2026-11-01T00:00:00Z')).toEqual(['b', 'f', 'a', 'c'])
		expect(list('2026-11-20T00:00:00Z', ['c'])).toEqual(['b', 'f', 'a', 'c'])
	})

	it("lists an agent's open threads with the admin for its memory, not its favours", () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		insertThread(sql, thread('b', '2026-12-02T10:00:00Z'))
		insertThread(sql, { ...favour('f'), agent: 'product-2' })
		closeThreadRow(sql, 'a', 'admin:u', '2026-12-03T10:00:00Z')
		expect(roots(openThreadRows(sql, 'product-2'))).toEqual(['b'])
	})

	it('closes a thread once', () => {
		const sql = room()
		insertThread(sql, thread('a', '2026-12-01T10:00:00Z'))
		expect(closeThreadRow(sql, 'a', 'admin:u', '2026-12-02T10:00:00Z')).toBe(
			true
		)
		expect(closeThreadRow(sql, 'a', 'admin:u', '2026-12-03T10:00:00Z')).toBe(
			false
		)
		expect(threadRow(sql, 'a')?.closed_at).toBe('2026-12-02T10:00:00Z')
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

	it("routes the admin's messages through CLEF in a shared room's threads only", () => {
		expect(routesThroughClef({ place: 'ready', kind: 'message' })).toBe(true)
		expect(routesThroughClef({ place: 'project:sunlo', kind: 'compose' })).toBe(
			true
		)
		expect(routesThroughClef({ place: 'ready', kind: 'meeting' })).toBe(false)
		expect(routesThroughClef({ place: 'ready', kind: 'favour' })).toBe(false)
		expect(
			routesThroughClef({ place: 'room:product-2', kind: 'compose' })
		).toBe(false)
	})
})

const post = (
	row: Parameters<typeof planPost>[0]['thread'] & { agent: string },
	author: string,
	extra: { replies?: number; close?: boolean; members?: Array<string> } = {}
) =>
	planPost({
		thread: row,
		members: extra.members ?? [row.agent],
		author,
		replies: extra.replies ?? 0,
		close: extra.close ?? false,
	})

describe('planPost', () => {
	const admins = {
		agent: 'product-2',
		kind: 'compose',
		started_by: 'admin:u',
		closed_at: null,
	} as const
	const favours = {
		agent: 'product-1',
		kind: 'favour',
		started_by: 'command-1',
		closed_at: null,
	} as const

	it("lets the admin and the members talk in the admin's thread, and wakes members for the admin", () => {
		expect(post(admins, 'admin:u')).toEqual({
			ok: true,
			closing: false,
			wakes: 'members',
		})
		expect(
			post(admins, 'product-1', { members: ['product-2', 'product-1'] })
		).toEqual({ ok: true, closing: false, wakes: null })
		expect(post(admins, 'product-2')).toEqual({
			ok: true,
			closing: false,
			wakes: null,
		})
		expect(post(admins, 'product-1')).toMatchObject({ ok: false })
	})

	it("leaves closing the admin's thread to the admin", () => {
		expect(post(admins, 'product-2', { close: true })).toMatchObject({
			ok: false,
		})
		expect(
			post({ ...admins, closed_at: '2026-12-02' }, 'admin:u')
		).toMatchObject({
			ok: false,
			status: 409,
		})
	})

	it('lets only the two agents in a favour post, not the admin', () => {
		expect(post(favours, 'admin:u')).toMatchObject({ ok: false })
		expect(post(favours, 'command-2')).toMatchObject({ ok: false })
		expect(
			post({ ...favours, closed_at: '2026-12-02' }, 'product-1')
		).toMatchObject({
			ok: false,
		})
	})

	it("wakes the asker for the owner's reply, even the one that closes it", () => {
		expect(post(favours, 'product-1')).toEqual({
			ok: true,
			closing: false,
			wakes: 'asker',
		})
		expect(post(favours, 'product-1', { close: true })).toEqual({
			ok: true,
			closing: true,
			wakes: 'asker',
		})
	})

	it("wakes the owner for the asker's reply, but not once it closes", () => {
		expect(post(favours, 'command-1')).toMatchObject({ wakes: 'owner' })
		expect(post(favours, 'command-1', { close: true })).toEqual({
			ok: true,
			closing: true,
			wakes: null,
		})
	})

	it('closes a favour at its last allowed reply', () => {
		expect(post(favours, 'command-1', { replies: THREAD_REPLIES - 1 })).toEqual(
			{
				ok: true,
				closing: true,
				wakes: null,
			}
		)
	})
})

describe("a thread's briefing", () => {
	const row: ThreadRow = {
		...thread('a', '2026-12-01T10:00:00Z'),
		closed_at: null,
		closed_by: null,
	}
	const alone = { agent: 'product-2', members: ['product-2'] } as const

	it('says where the thread is, what it is about, and where it began', () => {
		const text = threadText({
			thread: row,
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

	it('leaves "Where you were" out after the first run', () => {
		const text = threadText({
			thread: { ...row, kind: 'compose', project: null },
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
			agent: 'product-2',
			members: ['command-1', 'product-2', 'product-1'],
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

	it('gives a favour the note and the replies, and nothing of where it was asked', () => {
		const text = threadText({
			thread: { ...favour('f'), closed_at: null, closed_by: null },
			agent: 'product-1',
			members: ['product-1'],
			root: message(
				'f',
				'We ship Friday. How many users signed up this week?',
				{
					author: 'command-1',
					authorName: 'Janeway',
					place: 'room:command-1',
				}
			),
			room: 'your own room',
			sourceRoom: null,
			seed: null,
			unread: { since: false, messages: [] },
		})
		expect(text).toContain('## This favour')
		expect(text).toContain('Janeway asked you for a favour')
		expect(text).toContain('Janeway: We ship Friday.')
		expect(text).toContain('reply_in_thread')
		expect(text).not.toContain('own room')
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
		expect(openThreadsText([])).toBeNull()
	})
})
