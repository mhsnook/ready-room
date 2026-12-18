import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { columnsOf } from './github-log.fixture'
import { roomTable } from './rituals.fixture'
import {
	addConversationKeys,
	addThreadMembers,
	addTurnConversations,
	foldThreads,
	keyRunsByConversation,
	keyTurnsByAgent,
	moveFavoursOutOfThreads,
} from './conversations'
import type { Sql } from './paintings'

// The run tables as production has them before the migration.
function oldRoom() {
	const db = new DatabaseSync(':memory:')
	db.exec(`
		create table message (
			id text primary key, thread_with text, thread_run_at text
		);
		create table run_message (
			agent text not null, message_id text not null,
			primary key (agent, message_id)
		);
		create table main_run (agent text primary key, at text not null);
		create table edit_log (
			agent text not null, what text not null, at text not null, run text
		);
		create table run (
			id integer primary key autoincrement, agent text not null, thread text
		);
		create table conversation_run (
			agent text not null, conversation text not null, at text not null,
			primary key (agent, conversation)
		);
	`)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	sql`insert into main_run values ('product-1', '2026-12-01T10:00:00Z')`
	sql`insert into message values ('root-1', 'command-2', '2026-12-01T10:05:00Z')`
	sql`insert into message values ('root-2', 'command-2', null)`
	sql`insert into run_message values ('product-1', 'm-1')`
	sql`insert into edit_log values ('product-1', 'saved memory', 'x', null)`
	sql`insert into edit_log values ('command-2', 'added to-do', 'x', 'root-1')`
	sql`insert into run (agent, thread) values ('product-1', null)`
	sql`insert into run (agent, thread) values ('command-2', 'root-1')`
	return sql
}

const migrate = (sql: Sql) => keyRunsByConversation(sql, columnsOf(sql))

function expectMigrated(sql: Sql) {
	expect(
		sql`select agent, conversation, at from conversation_run order by agent`
	).toEqual([
		{
			agent: 'command-2',
			conversation: 'thread:root-1',
			at: '2026-12-01T10:05:00Z',
		},
		{ agent: 'product-1', conversation: 'memory', at: '2026-12-01T10:00:00Z' },
	])
	expect(sql`select conversation from run_message`).toEqual([
		{ conversation: 'memory' },
	])
	expect(sql`select agent, run from edit_log order by agent`).toEqual([
		{ agent: 'command-2', run: 'thread:root-1' },
		{ agent: 'product-1', run: 'memory' },
	])
	expect(sql`select agent, conversation from run order by agent`).toEqual([
		{ agent: 'command-2', conversation: 'thread:root-1' },
		{ agent: 'product-1', conversation: 'memory' },
	])
	expect(sql`select id from message where thread_run_at is not null`).toEqual(
		[]
	)
	expect(columnsOf(sql)('main_run').size).toBe(0)
}

describe('keyRunsByConversation', () => {
	it('keys every run by the Flue conversation it is in', () => {
		const sql = oldRoom()
		migrate(sql)
		expectMigrated(sql)
	})

	it('changes nothing when it runs again', () => {
		const sql = oldRoom()
		migrate(sql)
		migrate(sql)
		expectMigrated(sql)
	})

	it('finishes after an attempt that stopped halfway', () => {
		// The columns are in, edit_log is half rewritten, and main_run is
		// still there.
		const sql = oldRoom()
		sql`alter table run_message add column conversation text not null default 'memory'`
		sql`alter table run add column conversation text`
		sql`update edit_log set run = 'thread:root-1' where run = 'root-1'`
		migrate(sql)
		expectMigrated(sql)
	})

	it('works on a room that never had a main_run table', () => {
		const sql = oldRoom()
		sql`drop table main_run`
		migrate(sql)
		expect(sql`select conversation from conversation_run`).toEqual([
			{ conversation: 'thread:root-1' },
		])
	})
})

describe('addConversationKeys', () => {
	it('records conversations, starts shared rooms afresh, and runs again safely', () => {
		const sql = oldRoom()
		sql`create table admin_change (id integer primary key, agent text, what text, at text)`
		sql`create table cursor (agent text, place text, at text, pending_at text)`
		sql`insert into cursor (agent, place, at) values ('product-1', 'ready', 'x')`
		sql`insert into cursor (agent, place, at) values ('product-1', 'project:sunlo', 'x')`
		sql`insert into cursor (agent, place, at) values ('product-1', 'room:product-1', 'x')`
		addConversationKeys(sql, columnsOf(sql))
		addConversationKeys(sql, columnsOf(sql))
		expect(columnsOf(sql)('admin_change').has('conversation')).toBe(true)
		expect(columnsOf(sql)('message').has('run')).toBe(true)
		expect(sql`select place from cursor`).toEqual([{ place: 'room:product-1' }])
	})
})

describe('addTurnConversations', () => {
	it('puts every earlier turn in memory, and runs again safely', () => {
		const sql = oldRoom()
		sql`
			create table dm_turn (
				message_id text primary key, agent text not null, submission text,
				at text not null, claimed integer not null default 0, reply_id text,
				done integer not null default 0
			)`
		sql`insert into dm_turn (message_id, agent, at) values ('m-1', 'product-1', 'x')`
		addTurnConversations(sql, columnsOf(sql))
		addTurnConversations(sql, columnsOf(sql))
		expect(sql`select conversation from dm_turn`).toEqual([
			{ conversation: 'memory' },
		])
		sql`insert into dm_turn (message_id, agent, at, conversation) values ('m-2', 'product-1', 'y', 'dm:r')`
		expect(sql`select conversation from dm_turn order by at`).toEqual([
			{ conversation: 'memory' },
			{ conversation: 'dm:r' },
		])
	})
})

// The tables threads touch as production has them before foldThreads, and
// the thread table from the room's own DDL, which the constructor creates
// before any migration runs.
function roomWithTwoThreadModels() {
	const source = readFileSync('worker/crew/room.ts', 'utf8')
	const db = new DatabaseSync(':memory:')
	db.exec(`
		create table message (
			id text primary key, at text not null, author text not null,
			place text not null, parent text, run text,
			thread_with text, thread_closed_at text
		);
		create table dm_thread (
			root text primary key, agent text not null, kind text not null,
			project text, source text, started_by text not null, at text not null,
			seeded integer not null default 0, closed_at text, closed_by text
		);
		create table cursor (
			agent text not null, place text not null, at text, pending_at text,
			primary key (agent, place)
		);
		create table dm_turn (
			message_id text primary key, agent text not null, submission text,
			at text not null, claimed integer not null default 0, reply_id text,
			done integer not null default 0,
			conversation text not null default 'memory'
		);
		create table edit_log (
			agent text not null, what text not null, at text not null, run text
		);
		create table run_message (
			agent text not null, message_id text not null,
			conversation text not null default 'memory',
			primary key (agent, message_id)
		);
		create table conversation_run (
			agent text not null, conversation text not null, at text not null,
			primary key (agent, conversation)
		);
		create table admin_change (
			id integer primary key autoincrement, agent text not null,
			what text not null, at text not null, conversation text
		);
		create table run (
			id integer primary key autoincrement, agent text not null,
			thread text, conversation text
		);
	`)
	db.exec(
		/create table if not exists thread \([\s\S]*?\n\t\t\t\);/.exec(
			source
		)?.[0] ?? ''
	)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	sql`
		insert into dm_thread (root, agent, kind, project, source, started_by, at, seeded)
		values ('open', 'product-2', 'compose', 'sunlo', null, 'admin:u', 'T1', 1)`
	sql`
		insert into dm_thread (root, agent, kind, project, source, started_by, at, seeded, closed_at, closed_by)
		values ('shut', 'product-1', 'project', null, 'src', 'admin:u', 'T2', 1, 'T3', 'admin:u')`
	sql`
		insert into message (id, at, author, place, run, thread_with, thread_closed_at)
		values ('note', 'T4', 'command-1', 'room:command-1', 'shared:ready', 'product-1', null)`
	sql`
		insert into message (id, at, author, place, run, thread_with, thread_closed_at)
		values ('old-note', 'T5', 'command-2', 'room:command-2', null, 'product-2', 'T6')`
	sql`
		insert into message (id, at, author, place, parent, run)
		values ('reply', 'T7', 'product-2', 'thread:open', 'open', 'dm:open')`
	sql`
		insert into message (id, at, author, place, parent, run)
		values ('favour-reply', 'T5a', 'product-1', 'thread:note', 'note', 'thread:note')`
	sql`insert into cursor (agent, place, at) values ('product-2', 'thread:open', 'T7')`
	sql`insert into cursor (agent, place, at) values ('product-1', 'thread:shut', 'T3')`
	sql`
		insert into dm_turn (message_id, agent, submission, at, conversation)
		values ('asked', 'product-2', 's1', 'T8', 'dm:open')`
	sql`insert into edit_log values ('product-2', 'saved memory', 'T7', 'dm:open')`
	sql`insert into run_message values ('product-2', 'asked', 'dm:open')`
	sql`insert into conversation_run values ('product-2', 'dm:open', 'T8')`
	sql`
		insert into admin_change (agent, what, at, conversation)
		values ('product-2', 'dismissed', 'T8', 'dm:open')`
	sql`insert into run (agent, thread, conversation) values ('product-2', null, 'dm:open')`
	return sql
}

const fold = (sql: Sql) => foldThreads(sql, columnsOf(sql))

function expectFolded(sql: Sql) {
	expect(
		sql`select root, place, agent, kind, project, source, started_by, seeded, closed_at
			from thread order by root`
	).toEqual([
		{
			root: 'note',
			place: 'room:command-1',
			agent: 'product-1',
			kind: 'favour',
			project: null,
			source: null,
			started_by: 'command-1',
			seeded: 1,
			closed_at: null,
		},
		{
			root: 'old-note',
			place: 'room:command-2',
			agent: 'product-2',
			kind: 'favour',
			project: null,
			source: null,
			started_by: 'command-2',
			seeded: 1,
			closed_at: 'T6',
		},
		{
			root: 'open',
			place: 'room:product-2',
			agent: 'product-2',
			kind: 'compose',
			project: 'sunlo',
			source: null,
			started_by: 'admin:u',
			seeded: 1,
			closed_at: null,
		},
		{
			root: 'shut',
			place: 'room:product-1',
			agent: 'product-1',
			kind: 'project',
			project: null,
			source: 'src',
			started_by: 'admin:u',
			seeded: 1,
			closed_at: 'T3',
		},
	])
	expect(columnsOf(sql)('dm_thread').size).toBe(0)
}

describe('foldThreads', () => {
	it('makes every thread and side-thread a row of the thread table', () => {
		const sql = roomWithTwoThreadModels()
		fold(sql)
		expectFolded(sql)
	})

	it("moves every dm: run key to the thread's own key", () => {
		const sql = roomWithTwoThreadModels()
		fold(sql)
		expect(sql`select run from message where id = 'reply'`).toEqual([
			{ run: 'thread:open' },
		])
		for (const [table, column] of [
			['edit_log', 'run'],
			['run_message', 'conversation'],
			['conversation_run', 'conversation'],
			['admin_change', 'conversation'],
			['dm_turn', 'conversation'],
			['run', 'conversation'],
		] as const) {
			expect(columnValues(sql, table, column), table).toEqual(['thread:open'])
		}
		expect(sql`select thread from run`).toEqual([{ thread: 'open' }])
	})

	it("starts an open thread's new conversation from its latest messages, and lets an open favour's go on", () => {
		const sql = roomWithTwoThreadModels()
		fold(sql)
		expect(sql`select agent, place, at from cursor order by place`).toEqual([
			{ agent: 'product-1', place: 'thread:note', at: 'T5a' },
			{ agent: 'product-1', place: 'thread:shut', at: 'T3' },
		])
		expect(
			sql`select done, claimed from dm_turn where message_id = 'asked'`
		).toEqual([{ done: 1, claimed: 1 }])
	})

	it('changes nothing when it runs again', () => {
		const sql = roomWithTwoThreadModels()
		fold(sql)
		fold(sql)
		expectFolded(sql)
	})
})

// A whole column's values. A table name cannot be a bound value.
const columnValues = (sql: Sql, table: string, column: string) => {
	const strings = Object.assign([`select ${column} as value from ${table}`], {
		raw: [`select ${column} as value from ${table}`],
	}) as TemplateStringsArray
	return sql<{ value: string }>(strings).map((row) => row.value)
}

function sqlOf(db: DatabaseSync): Sql {
	return <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
}

const everyTurn = (sql: Sql) =>
	sql`select * from dm_turn order by message_id, agent`

describe('keyTurnsByAgent', () => {
	function oldTurns() {
		const db = new DatabaseSync(':memory:')
		db.exec(`
			create table dm_turn (
				message_id text primary key, agent text not null, submission text,
				at text not null, claimed integer not null default 0, reply_id text,
				done integer not null default 0,
				conversation text not null default 'memory'
			)`)
		const sql = sqlOf(db)
		sql`
			insert into dm_turn (message_id, agent, submission, at, claimed, reply_id, done, conversation)
			values ('m-1', 'product-1', 's1', 'T1', 1, 'r-1', 1, 'thread:t')`
		sql`
			insert into dm_turn (message_id, agent, at)
			values ('m-2', 'product-2', 'T2')`
		return sql
	}
	it('keeps every turn, keyed by message and agent', () => {
		const sql = oldTurns()
		const before = everyTurn(sql)
		keyTurnsByAgent(sql)
		expect(everyTurn(sql)).toEqual(before)
		sql`
			insert or ignore into dm_turn (message_id, agent, at, conversation)
			values ('m-1', 'command-1', 'T3', 'thread:t')`
		sql`
			insert or ignore into dm_turn (message_id, agent, at, conversation)
			values ('m-1', 'product-1', 'T4', 'thread:t')`
		expect(
			sql`select agent, at from dm_turn where message_id = 'm-1' order by agent`
		).toEqual([
			{ agent: 'command-1', at: 'T3' },
			{ agent: 'product-1', at: 'T1' },
		])
	})

	it("changes nothing when it runs again, or on the room's own table", () => {
		const sql = oldTurns()
		keyTurnsByAgent(sql)
		const once = everyTurn(sql)
		keyTurnsByAgent(sql)
		expect(everyTurn(sql)).toEqual(once)

		const fresh = new DatabaseSync(':memory:')
		fresh.exec(roomTable('dm_turn'))
		const freshSql = sqlOf(fresh)
		freshSql`insert into dm_turn (message_id, agent, at) values ('m', 'product-1', 'T')`
		keyTurnsByAgent(freshSql)
		expect(freshSql`select message_id, agent from dm_turn`).toEqual([
			{ message_id: 'm', agent: 'product-1' },
		])
	})
})

describe('addThreadMembers', () => {
	it("keeps every thread's agent, makes it the thread's member, once, and lets a new thread have none", () => {
		const db = new DatabaseSync(':memory:')
		db.exec(`
			create table thread (
				root text primary key, place text not null, agent text not null,
				kind text not null, project text, source text,
				started_by text not null, at text not null,
				seeded integer not null default 0, closed_at text, closed_by text
			)`)
		db.exec(roomTable('thread_member'))
		const sql = sqlOf(db)
		sql`
			insert into thread (root, place, agent, kind, started_by, at)
			values ('a', 'ready', 'product-1', 'message', 'admin:u', 'T1')`
		sql`
			insert into thread (root, place, agent, kind, started_by, at)
			values ('b', 'room:command-1', 'command-1', 'compose', 'admin:u', 'T2')`
		sql`
			insert into thread (root, place, agent, kind, started_by, at)
			values ('m', 'ready', 'command-1', 'meeting', 'admin:u', 'T3')`
		const before = sql`select * from thread order by root`
		addThreadMembers(sql)
		addThreadMembers(sql)
		expect(sql`select * from thread order by root`).toEqual(before)
		expect(sql`select * from thread_member order by root`).toEqual([
			{ root: 'a', agent: 'product-1', at: 'T1' },
			{ root: 'b', agent: 'command-1', at: 'T2' },
			{ root: 'm', agent: 'command-1', at: 'T3' },
		])
		sql`
			insert into thread (root, place, kind, started_by, at)
			values ('c', 'ready', 'message', 'admin:u', 'T3')`
		expect(sql`select agent from thread where root = 'c'`).toEqual([
			{ agent: null },
		])
	})

	it("leaves the room's own table as it is", () => {
		const db = new DatabaseSync(':memory:')
		db.exec(roomTable('thread'))
		db.exec(roomTable('thread_member'))
		const sql = sqlOf(db)
		addThreadMembers(sql)
		expect(sql`select count(*) as n from thread_member`).toEqual([{ n: 0 }])
	})
})

const moveFavours = (sql: Sql) =>
	moveFavoursOutOfThreads(sql, columnsOf(sql), 'NOW')

describe('moveFavoursOutOfThreads', () => {
	// Favours as threads, with their state copied onto the note.
	function oldFavours() {
		const db = new DatabaseSync(':memory:')
		db.exec(`
			create table message (
				id text primary key, at text not null, place text not null,
				parent text, receipt integer not null default 0, card text,
				run text, thread_with text, thread_closed_at text, thread_run_at text
			);
			create index message_thread_run on message (thread_with)
				where thread_run_at is not null;
		`)
		db.exec(roomTable('thread'))
		db.exec(roomTable('thread_member'))
		db.exec(roomTable('admin_change'))
		db.exec('alter table admin_change add column conversation text')
		db.exec(roomTable('favour'))
		const sql = sqlOf(db)
		// Open, asked in a product-1 thread by product-1's conversation there.
		sql`insert into message (id, at, place, parent, run, thread_with) values ('f-open', 'T1', 'thread:t-1', 't-1', 'thread:t-1', 'command-2')`
		// Closed by its helper, asked in the Ready Room, two replies and a card.
		sql`insert into message (id, at, place, run, thread_with, thread_closed_at) values ('f-helper', 'T2', 'ready', 'shared:ready', 'command-2', 'T5')`
		sql`insert into message (id, at, place, parent) values ('r-1', 'T3', 'thread:f-helper', 'f-helper')`
		sql`insert into message (id, at, place, parent) values ('r-2', 'T4', 'thread:f-helper', 'f-helper')`
		sql`insert into message (id, at, place, parent, card) values ('r-3', 'T4', 'thread:f-helper', 'f-helper', '{}')`
		// Closed by its asker, from before messages recorded their run.
		sql`insert into message (id, at, place, thread_with, thread_closed_at) values ('f-asker', 'T6', 'room:product', 'command-1', 'T7')`
		sql`insert into message (id, at, place) values ('t-1', 'T0', 'room:product')`
		sql`
			insert into thread (root, place, agent, kind, started_by, at, closed_at, closed_by) values
				('f-open', 'room:product', 'command-2', 'favour', 'product-1', 'T1', null, null),
				('f-helper', 'ready', 'command-2', 'favour', 'product-2', 'T2', 'T5', 'command-2'),
				('f-asker', 'room:product', 'command-1', 'favour', 'product-1', 'T6', 'T7', 'product-1'),
				('t-1', 'room:product', 'product-1', 'compose', 'admin:u', 'T0', null, null)`
		sql`
			insert into thread_member (root, agent, at) values
				('f-open', 'command-2', 'T1'), ('t-1', 'product-1', 'T0')`
		sql`
			insert into admin_change (agent, what, at, conversation) values
				('command-2', 'a note', 'T2', 'thread:f-open'),
				('product-1', 'another', 'T2', 'thread:t-1')`
		return sql
	}

	it('makes each favour a closed row of its own, and drops it from threads and the note', () => {
		const sql = oldFavours()
		moveFavours(sql)
		expect(
			sql`select root, place, parent, asker, asker_run, helper, state, closed_by, closed_at, turn, replies from favour order by root`
		).toEqual([
			{
				root: 'f-asker',
				place: 'room:product',
				parent: null,
				asker: 'product-1',
				asker_run: 'memory',
				helper: 'command-1',
				state: 'closed',
				closed_by: 'asker',
				closed_at: 'T7',
				turn: null,
				replies: 0,
			},
			{
				root: 'f-helper',
				place: 'ready',
				parent: null,
				asker: 'product-2',
				asker_run: 'shared:ready',
				helper: 'command-2',
				state: 'closed',
				closed_by: 'helper',
				closed_at: 'T5',
				turn: null,
				replies: 2,
			},
			{
				root: 'f-open',
				place: 'room:product',
				parent: 't-1',
				asker: 'product-1',
				asker_run: 'thread:t-1',
				helper: 'command-2',
				state: 'closed',
				closed_by: 'migrated',
				closed_at: 'NOW',
				turn: null,
				replies: 0,
			},
		])
		expect(sql`select root from thread`).toEqual([{ root: 't-1' }])
		expect(sql`select root from thread_member`).toEqual([{ root: 't-1' }])
		expect(sql`select conversation from admin_change order by agent`).toEqual([
			{ conversation: null },
			{ conversation: 'thread:t-1' },
		])
		expect([...columnsOf(sql)('message')]).not.toContain('thread_with')
		expect([...columnsOf(sql)('message')]).not.toContain('thread_closed_at')
		expect([...columnsOf(sql)('message')]).not.toContain('thread_run_at')
	})

	it('changes nothing when it runs again, or in a fresh room', () => {
		const sql = oldFavours()
		moveFavours(sql)
		const once = sql`select * from favour order by root`
		moveFavours(sql)
		expect(sql`select * from favour order by root`).toEqual(once)

		const fresh = new DatabaseSync(':memory:')
		fresh.exec(
			[
				roomTable('message'),
				roomTable('thread'),
				roomTable('thread_member'),
				roomTable('admin_change'),
				roomTable('favour'),
				'alter table admin_change add column conversation text;',
				'alter table message add column run text;',
			].join('\n')
		)
		const freshSql = sqlOf(fresh)
		moveFavours(freshSql)
		expect(freshSql`select count(*) as n from favour`).toEqual([{ n: 0 }])
	})
})
