import {
	displayName,
	isCrewKey,
	projectOfPlace,
	type CharterEntryType,
	type CrewKey,
} from '../../shared/crew'
import {
	CHARTER_TEXT_MAX,
	CREW_CHARTER,
	isWorkspaceKind,
	type KeptMoveType,
	type KeptRefType,
	type KeptType,
} from '../../shared/kept'
import type { Sql } from './paintings'

// What the settings page lists, across every agent and every charter, and
// the bulk delete and move it sends. The room runs each batch in one
// transaction and tells each agent once, in one line, what the batch did to
// its workspace.

type WorkspaceKind = 'memory' | 'todo' | 'open-item'
type Verb = 'deleted' | 'moved-out' | 'moved-in'

type Event = {
	agent: CrewKey
	verb: Verb
	type: WorkspaceKind
	text: string
	// Who the entry went to, or came from, in a move.
	other?: CrewKey
}

export type KeptResult = {
	count: number
	// One line for each agent the batch changed, for admin_change.
	notices: Array<{ agent: CrewKey; what: string }>
	// The charters it changed, apart from the crew's.
	charters: Array<string>
	knowledge: boolean
}

type CharterKind = CharterEntryType['kind']

const mine = <T extends { agent: string }>(rows: Array<T>) =>
	rows.filter((row): row is T & { agent: CrewKey } => isCrewKey(row.agent))

export function readKept(sql: Sql): KeptType {
	return {
		memory: mine(
			sql<KeptType['memory'][number]>`
				select id, agent, kind, domain, text, at from memory
				order by at desc, id desc`
		),
		todos: mine(
			sql<{
				id: number
				agent: string
				text: string
				note: string | null
				done: number
				at: string
				done_at: string | null
				thread: string | null
			}>`select * from todo order by done, at desc, id desc`
		).map((row) => ({
			id: row.id,
			agent: row.agent,
			text: row.text,
			note: row.note,
			done: row.done === 1,
			at: row.at,
			doneAt: row.done_at,
			thread: row.thread,
		})),
		openItems: mine(
			sql<KeptType['openItems'][number]>`
				select id, agent, title, tag, at from open_item
				where closed_at is null
				order by at desc, id desc`
		),
		charter: sql<KeptType['charter'][number]>`
			select id, room as owner, kind, text, at, kept_at as keptAt
			from charter where status = 'kept'
			order by room, kind, id`,
		knowledge: sql<KeptType['knowledge'][number]>`
			select id, text, at from common_knowledge order by id`,
	}
}

const unique = (refs: Array<KeptRefType>) => [
	...new Map(refs.map((ref) => [`${ref.type}:${ref.id}`, ref])).values(),
]

export function deleteKept(
	sql: Sql,
	refs: Array<KeptRefType>,
	at: string
): KeptResult {
	const events: Array<Event> = []
	const charters = new Set<string>()
	let knowledge = false
	let count = 0
	for (const { type, id } of unique(refs)) {
		if (type === 'charter') {
			// Dropped, as the details panel drops one, not deleted.
			const [row] = sql<{ room: string }>`
				update charter set status = 'dropped'
				where id = ${id} and status = 'kept'
				returning room`
			if (!row) continue
			charters.add(row.room)
		} else if (type === 'knowledge') {
			const [row] = sql<{ id: number }>`
				delete from common_knowledge where id = ${id} returning id`
			if (!row) continue
			knowledge = true
		} else {
			const row = removeWorkspaceRow(sql, type, id, at)
			if (!row) continue
			if (isCrewKey(row.agent)) {
				events.push({ agent: row.agent, verb: 'deleted', type, text: row.text })
			}
		}
		count += 1
	}
	return { count, notices: notices(events), charters: [...charters], knowledge }
}

// An open item is closed rather than deleted, as the details panel does.
function removeWorkspaceRow(
	sql: Sql,
	type: WorkspaceKind,
	id: number,
	at: string
) {
	type Row = { agent: string; text: string }
	if (type === 'memory') {
		return sql<Row>`delete from memory where id = ${id} returning agent, text`[0]
	}
	if (type === 'todo') {
		return sql<Row>`delete from todo where id = ${id} returning agent, text`[0]
	}
	return sql<Row>`
		update open_item set closed_at = ${at}
		where id = ${id} and closed_at is null
		returning agent, title as text`[0]
}

// What an entry becomes in the charter it moves to: a project keeps rules,
// and an agent's room principles and lessons.
export function charterKindFor(
	to: string,
	from: CharterKind | null,
	chosen: 'principle' | 'lesson' | undefined
): CharterKind {
	if (projectOfPlace(to)) return 'rule'
	if (from === 'principle' || from === 'lesson') return from
	return chosen ?? 'principle'
}

export function moveKept(
	sql: Sql,
	input: KeptMoveType,
	at: string
): KeptResult | { error: string } {
	const refs = unique(input.items)
	const workspace = refs.filter((ref) => isWorkspaceKind(ref.type))
	if (workspace.length && workspace.length < refs.length) {
		return {
			error:
				'Move memories, to-dos and open items apart from charter entries: one goes to an agent, the other to a charter.',
		}
	}
	if (workspace.length) {
		if (!isCrewKey(input.to)) {
			return { error: 'Memories, to-dos and open items move to an agent.' }
		}
		return moveWorkspace(sql, refs, input.to)
	}
	const project = projectOfPlace(input.to)
	if (project && !sql`select key from project where key = ${project}`.length) {
		return { error: `There is no project "${project}".` }
	}
	return moveCharter(sql, refs, input, at)
}

function moveWorkspace(
	sql: Sql,
	refs: Array<KeptRefType>,
	to: CrewKey
): KeptResult {
	const events: Array<Event> = []
	let count = 0
	for (const { type, id } of refs) {
		const kind = type as WorkspaceKind
		const row = workspaceRow(sql, kind, id)
		if (!row || row.agent === to) continue
		if (kind === 'memory') sql`update memory set agent = ${to} where id = ${id}`
		if (kind === 'todo') sql`update todo set agent = ${to} where id = ${id}`
		if (kind === 'open-item') {
			sql`update open_item set agent = ${to} where id = ${id}`
		}
		count += 1
		if (isCrewKey(row.agent)) {
			events.push(
				{
					agent: row.agent,
					verb: 'moved-out',
					type: kind,
					text: row.text,
					other: to,
				},
				{
					agent: to,
					verb: 'moved-in',
					type: kind,
					text: row.text,
					other: row.agent,
				}
			)
		}
	}
	return { count, notices: notices(events), charters: [], knowledge: false }
}

function workspaceRow(sql: Sql, type: WorkspaceKind, id: number) {
	type Row = { agent: string; text: string }
	if (type === 'memory') {
		return sql<Row>`select agent, text from memory where id = ${id}`[0]
	}
	if (type === 'todo') {
		return sql<Row>`select agent, text from todo where id = ${id}`[0]
	}
	return sql<Row>`
		select agent, title as text from open_item
		where id = ${id} and closed_at is null`[0]
}

type CharterRow = {
	id: number
	room: string
	kind: CharterKind
	text: string
	why: string | null
	at: string
}
type KnowledgeRow = { id: number; text: string; at: string }
type Moving =
	| { from: 'charter'; row: CharterRow }
	| { from: 'knowledge'; row: KnowledgeRow }

// Reads every entry first, so a batch with one entry too long for where it
// goes changes nothing.
function moveCharter(
	sql: Sql,
	refs: Array<KeptRefType>,
	input: KeptMoveType,
	at: string
): KeptResult | { error: string } {
	const { to } = input
	const rows = refs.flatMap(
		(ref): Array<Moving> =>
			ref.type === 'charter'
				? sql<CharterRow>`
					select id, room, kind, text, why, at from charter
					where id = ${ref.id} and status = 'kept'`.map((row) => ({
						from: 'charter' as const,
						row,
					}))
				: sql<KnowledgeRow>`
					select id, text, at from common_knowledge
					where id = ${ref.id}`.map((row) => ({
						from: 'knowledge' as const,
						row,
					}))
	)
	const tooLong = rows.find(
		({ row }) => to !== CREW_CHARTER && row.text.length > CHARTER_TEXT_MAX
	)
	if (tooLong) {
		return {
			error: `A charter entry holds at most ${CHARTER_TEXT_MAX} characters, and "${quote(tooLong.row.text, 40)}" is longer. Shorten it first.`,
		}
	}
	const reasoned = rows.find(
		(entry) => to === CREW_CHARTER && entry.from === 'charter' && entry.row.why
	)
	if (reasoned) {
		return {
			error: `"${quote(reasoned.row.text, 40)}" keeps the reason it was proposed for, and the crew's charter has no place for one. Move it to another charter, or drop it and write it again.`,
		}
	}
	const charters = new Set<string>()
	let knowledge = false
	let count = 0
	for (const entry of rows) {
		if (entry.from === 'charter') {
			const { row } = entry
			if (to === CREW_CHARTER) {
				sql`insert into common_knowledge (text, at) values (${row.text}, ${row.at})`
				sql`delete from charter where id = ${row.id}`
				knowledge = true
			} else {
				const kind = charterKindFor(to, row.kind, input.kind)
				if (row.room === to && row.kind === kind) continue
				sql`update charter set room = ${to}, kind = ${kind} where id = ${row.id}`
				charters.add(to)
			}
			charters.add(row.room)
		} else {
			if (to === CREW_CHARTER) continue
			const { row } = entry
			sql`
				insert into charter (room, kind, text, why, status, at, kept_at)
				values (${to}, ${charterKindFor(to, null, input.kind)}, ${row.text}, null, 'kept', ${row.at}, ${at})`
			sql`delete from common_knowledge where id = ${row.id}`
			knowledge = true
			charters.add(to)
		}
		count += 1
	}
	return { count, notices: [], charters: [...charters], knowledge }
}

const nouns: Record<WorkspaceKind, [string, string]> = {
	memory: ['memory', 'memories'],
	todo: ['to-do', 'to-dos'],
	'open-item': ['open item', 'open items'],
}

const QUOTED = 5

const quote = (text: string, max = 100) => {
	const line = text.replace(/\s+/g, ' ').trim()
	return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

const quotes = (texts: Array<string>) => {
	const shown = texts
		.slice(0, QUOTED)
		.map((text) => `"${quote(text)}"`)
		.join(', ')
	const rest = texts.length - QUOTED
	return rest > 0 ? `${shown}, and ${rest} more` : shown
}

function part(
	verb: Verb,
	type: WorkspaceKind,
	texts: Array<string>,
	other?: CrewKey
) {
	const [one, many] = nouns[type]
	const n = texts.length
	const name = other ? displayName(other) : ''
	const head =
		verb === 'deleted'
			? `${type === 'open-item' ? 'closed' : 'deleted'} ${n === 1 ? `your ${one}` : `${n} of your ${many}`}`
			: verb === 'moved-out'
				? `moved ${n === 1 ? `your ${one}` : `${n} of your ${many}`} to ${name}`
				: `gave you ${n === 1 ? `${name}'s ${one}` : `${n} of ${name}'s ${many}`}`
	return `${head}: ${quotes(texts)}`
}

// One line for each agent, which its briefing prints after "The admin".
export function notices(events: Array<Event>) {
	const byAgent = new Map<CrewKey, Map<string, Array<Event>>>()
	for (const event of events) {
		const groups = byAgent.get(event.agent) ?? new Map<string, Array<Event>>()
		const key = `${event.verb}:${event.type}:${event.other ?? ''}`
		groups.set(key, [...(groups.get(key) ?? []), event])
		byAgent.set(event.agent, groups)
	}
	return [...byAgent].map(([agent, groups]) => ({
		agent,
		what: [...groups.values()]
			.map((group) =>
				part(
					group[0].verb,
					group[0].type,
					group.map((event) => event.text),
					group[0].other
				)
			)
			.join('; '),
	}))
}
