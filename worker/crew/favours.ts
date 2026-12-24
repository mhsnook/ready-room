import {
	displayName,
	threadPlace,
	type CrewKey,
	type CrewMessageType,
	type FavourEndType,
	type FavourType,
	type PlaceType,
} from '../../shared/crew'
import { stamp, timelineText, type UnreadTimeline } from './briefing'
import type { Sql } from './paintings'
import type { RunKey } from './runs'

// A favour one agent asks of another with pass_note (docs/favours.md). The
// lifecycle is `step`, which follows spec/favours/proposed.spock: a favour
// moves when a side's run ends, not on each post. Everything else in the room
// reaches a favour through the room's favour methods, never this table.

export const FAVOUR_REPLIES = 10

export type FavourSide = NonNullable<FavourType['turn']>

export type Favour = {
	state: FavourType['state']
	closedBy: FavourEndType | null
	// The side that was woken and has not yet finished its run.
	turn: FavourSide | null
	// That side has posted since it was woken.
	posted: boolean
	replies: number
	// The thread the note was passed in has closed; nobody is woken again.
	threadClosed: boolean
}

export type FavourEvent =
	| { type: 'post'; side: FavourSide; close: boolean }
	// `cardWaiting`: a card the helper brought in the favour waits on the
	// admin, whose answer or dismissal starts the helper's next run. `failed`: the run
	// failed, or its wake could not be delivered.
	| {
			type: 'turnEnded'
			side: FavourSide
			cardWaiting?: boolean
			failed?: boolean
	  }
	| { type: 'threadClosed' }
	| { type: 'adminClose' }

export type Stepped =
	| { ok: true; favour: Favour; wake: FavourSide | null }
	| { ok: false; error: string }

export const askedFavour = (refused: boolean): Favour => ({
	state: refused ? 'refused' : 'open',
	closedBy: null,
	turn: refused ? null : 'helper',
	posted: false,
	replies: 0,
	threadClosed: false,
})

// Whether what becomes of a helper's card reaches its conversation in the
// favour, whose run can still post there. Otherwise it goes to its `memory`.
export const helperHears = (favour: Favour) =>
	favour.state === 'open' && favour.turn === 'helper'

const other = (side: FavourSide): FavourSide =>
	side === 'helper' ? 'asker' : 'helper'

export function step(
	favour: Favour,
	event: FavourEvent,
	limit = FAVOUR_REPLIES
): Stepped {
	switch (event.type) {
		case 'post': {
			if (favour.state !== 'open') {
				return { ok: false, error: 'That favour is closed.' }
			}
			if (favour.turn !== event.side) {
				return {
					ok: false,
					error:
						event.side === 'asker'
							? 'They are still on it: wait for their reply.'
							: 'The asker has the favour now: wait for them.',
				}
			}
			const replies = favour.replies + 1
			const closing = event.close || replies >= limit
			return {
				ok: true,
				wake: null,
				favour: {
					...favour,
					replies,
					posted: true,
					state: closing ? 'closed' : 'open',
					closedBy: event.close ? event.side : closing ? 'limit' : null,
				},
			}
		}
		case 'turnEnded': {
			if (favour.turn !== event.side) {
				return { ok: true, favour, wake: null }
			}
			const ended = { ...favour, turn: null, posted: false }
			if (event.side === 'asker' && event.failed && !favour.posted) {
				return {
					ok: true,
					wake: null,
					favour:
						favour.state === 'open'
							? { ...ended, state: 'closed', closedBy: 'undelivered' }
							: ended,
				}
			}
			if (favour.state === 'open') {
				if (favour.posted) {
					const next = other(event.side)
					return { ok: true, favour: { ...ended, turn: next }, wake: next }
				}
				if (event.side === 'helper' && event.cardWaiting) {
					return { ok: true, favour, wake: null }
				}
				const lapsed = event.side === 'helper'
				return {
					ok: true,
					favour: {
						...ended,
						state: 'closed',
						closedBy: lapsed ? 'lapsed' : 'answered',
					},
					wake: lapsed && !favour.threadClosed ? 'asker' : null,
				}
			}
			// The helper's last reply closed it: the asker still hears it.
			const heard =
				event.side === 'helper' &&
				favour.posted &&
				!favour.threadClosed &&
				(favour.closedBy === 'helper' || favour.closedBy === 'limit')
			return { ok: true, favour: ended, wake: heard ? 'asker' : null }
		}
		case 'threadClosed':
			return {
				ok: true,
				wake: null,
				favour: {
					...favour,
					threadClosed: true,
					...(favour.state === 'open'
						? { state: 'closed' as const, closedBy: 'thread' as const }
						: {}),
				},
			}
		case 'adminClose':
			if (favour.state !== 'open') {
				return { ok: false, error: 'That favour is closed.' }
			}
			return {
				ok: true,
				wake: null,
				favour: { ...favour, state: 'closed', closedBy: 'admin' },
			}
	}
}

// The helper's <crew-context> section. It is told nothing of where the note
// was asked.
export function favourText(input: {
	asker: CrewKey
	at: string
	note: CrewMessageType
	unread: UnreadTimeline
}) {
	return [
		`## This favour\n\n${displayName(input.asker)} asked you for a favour with a note on ${stamp(input.at)}. You have not seen where they asked it, only the note, which says what you need to know, and the replies. Answer with reply_to_favour, as briefly as the favour allows, and set close when it is done. They hear your reply when this run ends; a run that ends without one closes the favour, unless a card you brought here still waits on the admin. This conversation ends with the favour: save what lasts with remember.\n\nThe note:\n${timelineText([input.note])}`,
		input.unread.since
			? '## This favour since your last run'
			: '## This favour, latest messages',
		timelineText(input.unread.messages) || '(nothing new)',
	].join('\n\n')
}

// ---- The room's `favour` table --------------------------------------------

export type FavourRow = {
	root: string
	place: PlaceType
	// The thread the note was passed in, if it was.
	parent: string | null
	asker: CrewKey
	// The asker's conversation that passed the note, which hears the replies.
	asker_run: RunKey
	helper: CrewKey
	at: string
	state: Favour['state']
	closed_by: FavourEndType | null
	closed_at: string | null
	turn: FavourSide | null
	// The message that woke the side whose turn it is.
	turn_message: string | null
	posted: number
	replies: number
	thread_closed: number
}

export const favourOf = (row: FavourRow): Favour => ({
	state: row.state,
	closedBy: row.closed_by,
	turn: row.turn,
	posted: row.posted === 1,
	replies: row.replies,
	threadClosed: row.thread_closed === 1,
})

export const favourRow = (sql: Sql, root: string): FavourRow | null =>
	sql<FavourRow>`select * from favour where root = ${root}`[0] ?? null

export function insertFavour(
	sql: Sql,
	row: Pick<
		FavourRow,
		'root' | 'place' | 'parent' | 'asker' | 'asker_run' | 'helper' | 'at'
	>,
	favour: Favour
): FavourRow {
	const columns = columnsOf(favour, row.at, row.root)
	sql`
		insert into favour (root, place, parent, asker, asker_run, helper, at,
			state, closed_by, closed_at, turn, turn_message, posted, replies, thread_closed)
		values (${row.root}, ${row.place}, ${row.parent}, ${row.asker}, ${row.asker_run},
			${row.helper}, ${row.at}, ${columns.state}, ${columns.closed_by}, ${columns.closed_at},
			${columns.turn}, ${columns.turn_message}, ${columns.posted}, ${columns.replies},
			${columns.thread_closed})`
	return { ...row, ...columns }
}

function columnsOf(favour: Favour, at: string, turnMessage: string | null) {
	return {
		state: favour.state,
		closed_by: favour.closedBy,
		closed_at: favour.state === 'closed' ? at : null,
		turn: favour.turn,
		turn_message: favour.turn ? turnMessage : null,
		posted: favour.posted ? 1 : 0,
		replies: favour.replies,
		thread_closed: favour.threadClosed ? 1 : 0,
	}
}

// Saves a step's result. `turnMessage` is the wake that starts the next
// turn, when the step hands the turn over.
export function saveFavour(
	sql: Sql,
	before: FavourRow,
	favour: Favour,
	at: string,
	turnMessage: string | null = before.turn_message
): FavourRow {
	const columns = columnsOf(favour, at, turnMessage)
	const closedAt = before.closed_at ?? columns.closed_at
	sql`
		update favour set state = ${columns.state}, closed_by = ${columns.closed_by},
			closed_at = ${closedAt}, turn = ${columns.turn},
			turn_message = ${columns.turn_message}, posted = ${columns.posted},
			replies = ${columns.replies}, thread_closed = ${columns.thread_closed}
		where root = ${before.root}`
	return { ...before, ...columns, closed_at: closedAt }
}

// The favours asked in a thread, by the thread's first message.
export const favoursAskedIn = (sql: Sql, parent: string): Array<FavourRow> =>
	sql<FavourRow>`select * from favour where parent = ${parent}`

// The asker's turns that its run in `run` is taking: the favours whose reply
// the run received (`run_message`).
export const askerTurnsIn = (
	sql: Sql,
	asker: CrewKey,
	run: RunKey
): Array<FavourRow> =>
	sql<FavourRow>`
		select favour.* from favour
		join run_message on run_message.message_id = favour.turn_message
		where run_message.agent = ${asker} and run_message.conversation = ${run}
			and favour.asker = ${asker} and favour.turn = 'asker'`

// The places of the favours' replies that live in `place`, for the cards
// counted there.
export const favourPlacesIn = (sql: Sql, place: PlaceType): Array<string> =>
	sql<{ root: string }>`select root from favour where place = ${place}`.map(
		(row) => threadPlace(row.root)
	)

// The places of the replies of the favours `helper` did whose cards are
// answered to its `memory` (helperHears), but for those closed before `since`.
export const favourPlacesForMemory = (
	sql: Sql,
	helper: CrewKey,
	since: string
): Array<string> =>
	sql<{ root: string }>`
		select root from favour
		where helper = ${helper} and (
			(state = 'open' and turn = 'asker')
			or (state != 'open' and closed_at >= ${since})
		)`.map((row) => threadPlace(row.root))

// Every favour the app lists: open ones, those closed or refused since
// `since`, those in `keep`, and those asked in the threads `askedIn`, newest
// first.
export const shownFavourRows = (
	sql: Sql,
	since: string,
	keep: ReadonlyArray<string>,
	askedIn: ReadonlyArray<string>
): Array<FavourRow> =>
	sql<FavourRow>`
		select * from favour
		where state = 'open' or at >= ${since} or closed_at >= ${since}
			or root in (select value from json_each(${JSON.stringify(keep)}))
			or parent in (select value from json_each(${JSON.stringify(askedIn)}))
		order by at desc`
