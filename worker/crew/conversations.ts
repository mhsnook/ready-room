import { MAIN_RUN } from './runs'
import type { Sql } from './paintings'

// Runs were keyed two ways: an agent's main run by the agent alone
// (main_run, and a null edit_log.run), and a side-thread run by the
// thread's first message (message.thread_run_at, and that id in
// edit_log.run). Both become the Flue conversation the run is in: `memory`,
// or `thread:<first message id>`. Safe to run again after any part of it.
export function keyRunsByConversation(
	sql: Sql,
	columns: (table: string) => Set<string>
) {
	sql`
		create table if not exists conversation_run (
			agent text not null,
			conversation text not null,
			at text not null,
			primary key (agent, conversation)
		)`
	if (!columns('run_message').has('conversation')) {
		sql`
			alter table run_message
			add column conversation text not null default 'memory'`
	}
	if (!columns('run').has('conversation')) {
		sql`alter table run add column conversation text`
	}
	sql`
		update run set conversation = coalesce('thread:' || thread, ${MAIN_RUN})
		where conversation is null`
	sql`update edit_log set run = ${MAIN_RUN} where run is null`
	sql`
		update edit_log set run = 'thread:' || run
		where run != ${MAIN_RUN} and run not like 'thread:%'`
	if (columns('main_run').size) {
		sql`
			insert or ignore into conversation_run (agent, conversation, at)
			select agent, ${MAIN_RUN}, at from main_run`
		sql`drop table main_run`
	}
	sql`
		insert or ignore into conversation_run (agent, conversation, at)
		select thread_with, 'thread:' || id, thread_run_at from message
		where thread_run_at is not null and thread_with is not null`
	sql`update message set thread_run_at = null where thread_run_at is not null`
	sql`drop index if exists message_thread_run`
}

// Each shared room gets a conversation of its own.
// - A message records the conversation that posted it (message.run, null
//   for posts from no run), so a card's answer and a side-thread's replies go
//   back there, and a run's outcome counts only its own posts.
// - A note for the admin's change records the conversation that should hear
//   it (admin_change.conversation, null for `memory`).
// - The cursors of the shared rooms go: `memory` read every shared room
//   before, so each shared room's new conversation starts from the room's
//   latest messages instead of the few since `memory` last read it.
export function addConversationKeys(
	sql: Sql,
	columns: (table: string) => Set<string>
) {
	if (!columns('admin_change').has('conversation')) {
		sql`alter table admin_change add column conversation text`
	}
	if (!columns('message').has('run')) {
		sql`alter table message add column run text`
	}
	sql`delete from cursor where place not like 'room:%'`
}

// A streamed reply can be in a thread in the agent's own room as well as in
// `memory`, so each turn records its conversation. Every turn before this
// was in `memory`. One added column, so running it again does nothing.
export function addTurnConversations(
	sql: Sql,
	columns: (table: string) => Set<string>
) {
	if (!columns('dm_turn').has('conversation')) {
		sql`
			alter table dm_turn
			add column conversation text not null default 'memory'`
	}
}

// Threads in an agent's room (dm_thread) and side-threads (columns on their
// first message) become rows of one `thread` table, which the room's DDL
// creates, and a side-thread becomes a favour owned by its helper.
// - A thread's conversation was `dm:<root>` and becomes `thread:<root>`, a
//   Flue conversation that starts empty. Its owner's cursor on the thread
//   goes, so the first run there reads the thread's latest messages.
// - A turn not yet streamed was sent to the old conversation, which nothing
//   reads after this, so it counts as done.
// - A side-thread's conversation was already `thread:<root>` and goes on,
//   but its briefing kept no cursor, so an open favour's owner gets one at
//   the favour's latest reply and does not read the replies again.
// - The side-thread columns stay on `message`, for the app's sake until it
//   reads the thread table.
// Safe to run again: the dm part runs while dm_thread exists, and the
// favours are inserted or ignored.
export function foldThreads(sql: Sql, columns: (table: string) => Set<string>) {
	if (columns('dm_thread').size) {
		sql`
			insert or ignore into thread
				(root, place, agent, kind, project, source, started_by, at, seeded, closed_at, closed_by)
			select root, 'room:' || agent, agent, kind, project, source, started_by, at,
				seeded, closed_at, closed_by
			from dm_thread`
		sql`
			delete from cursor
			where place in (
				select 'thread:' || root from dm_thread where closed_at is null
			)`
		sql`
			update dm_turn set done = 1, claimed = 1
			where done = 0 and conversation like 'dm:%'`
		sql`update message set run = 'thread:' || substr(run, 4) where run like 'dm:%'`
		sql`update edit_log set run = 'thread:' || substr(run, 4) where run like 'dm:%'`
		sql`
			update run_message set conversation = 'thread:' || substr(conversation, 4)
			where conversation like 'dm:%'`
		sql`
			update conversation_run set conversation = 'thread:' || substr(conversation, 4)
			where conversation like 'dm:%'`
		sql`
			update admin_change set conversation = 'thread:' || substr(conversation, 4)
			where conversation like 'dm:%'`
		sql`
			update dm_turn set conversation = 'thread:' || substr(conversation, 4)
			where conversation like 'dm:%'`
		sql`
			update run
			set thread = substr(conversation, 4),
				conversation = 'thread:' || substr(conversation, 4)
			where conversation like 'dm:%'`
		sql`drop table dm_thread`
	}
	if (columns('message').has('thread_with')) {
		sql`
			insert or ignore into cursor (agent, place, at)
			select note.thread_with, 'thread:' || note.id, max(reply.at)
			from message as note
			join message as reply on reply.parent = note.id
			where note.thread_with is not null and note.thread_closed_at is null
			group by note.id`
		sql`
			insert or ignore into thread
				(root, place, agent, kind, project, source, started_by, at, seeded, closed_at, closed_by)
			select id, place, thread_with, 'favour', null, null, author, at, 1,
				thread_closed_at, null
			from message where thread_with is not null`
	}
}

// A thread has members (the room's `thread_member`, which its DDL creates),
// and `thread.agent` becomes the one agent a thread is with, or null for a
// shared room's thread, which is with whoever the admin's messages in it
// wake. SQLite cannot drop NOT NULL in place, so the table is rebuilt.
// Every thread so far has the one agent it was started with as its member,
// and a shared room's thread keeps it as a member only. Safe to run again.
export function addThreadMembers(sql: Sql) {
	const required = sql<{ notnull: number }>`
		select "notnull" from pragma_table_info('thread') where name = 'agent'`[0]
		?.notnull
	if (required) {
		sql`
			create table thread_without_agent (
				root text primary key,
				place text not null,
				agent text,
				kind text not null,
				project text,
				source text,
				started_by text not null,
				at text not null,
				seeded integer not null default 0,
				closed_at text,
				closed_by text
			)`
		sql`
			insert into thread_without_agent
			select root, place, agent, kind, project, source, started_by, at,
				seeded, closed_at, closed_by
			from thread`
		sql`drop table thread`
		sql`alter table thread_without_agent rename to thread`
		sql`create index if not exists thread_place on thread (place)`
		sql`create index if not exists thread_agent on thread (agent)`
	}
	sql`
		insert or ignore into thread_member (root, agent, at)
		select root, agent, at from thread where agent is not null`
	sql`
		update thread set agent = null
		where place not like 'room:%' and kind not in ('meeting', 'favour')`
}

// One admin message in a thread with several agents is a user turn for each
// of them it wakes, so a turn is keyed by message and agent. SQLite cannot
// change a primary key in place, so the table is rebuilt. Safe to run again:
// a table already keyed by agent is left as it is.
export function keyTurnsByAgent(sql: Sql) {
	const keyed = sql<{ pk: number }>`
		select pk from pragma_table_info('dm_turn') where name = 'agent'`[0]?.pk
	if (keyed) return
	sql`
		create table dm_turn_by_agent (
			message_id text not null,
			agent text not null,
			submission text,
			at text not null,
			claimed integer not null default 0,
			reply_id text,
			done integer not null default 0,
			conversation text not null default 'memory',
			primary key (message_id, agent)
		)`
	sql`
		insert into dm_turn_by_agent
			(message_id, agent, submission, at, claimed, reply_id, done, conversation)
		select message_id, agent, submission, at, claimed, reply_id, done, conversation
		from dm_turn`
	sql`drop table dm_turn`
	sql`alter table dm_turn_by_agent rename to dm_turn`
}
