import {
	placeOf,
	roomKeys,
	threadPlace,
	type MessagePlaceType,
	type RoomKey,
	type SharedPlaceType,
} from '../../shared/crew'
import { dmThreadRow } from './dm-threads'
import type { Sql } from './paintings'
import { dmOfRun, MAIN_RUN, runOfPlace, threadOfRun, type RunKey } from './runs'

// Where cards wait: an agent's room together with the threads in it, one
// thread, or a shared room. A card lands where the run that brought it was
// talking (placeForRun), so a room's cards are its own timeline's and its
// threads'.
export type CardsIn =
	| { room: RoomKey }
	| { thread: string }
	| { shared: SharedPlaceType }

// The place, and the agent whose threads count with it. A thread or a
// shared room has no agent, so `agent` is null and only `place` matches.
const scope = (where: CardsIn) =>
	'room' in where
		? { place: placeOf(where.room), agent: where.room as string | null }
		: 'thread' in where
			? { place: threadPlace(where.thread), agent: null }
			: { place: where.shared, agent: null }

// Cards that wait on the admin's answer: one with actions, or a flow with a
// step not yet approved. A card with no actions (know, brief) asks nothing.
export function cardsWaiting<T>(sql: Sql, where: CardsIn): Array<T> {
	const { place, agent } = scope(where)
	return sql<T>`
		select * from message
		where (
				place = ${place}
				or place in (
					select 'thread:' || root from dm_thread where agent = ${agent}
				)
			)
			and card is not null and answer is null
			and (
				json_array_length(card, '$.actions') > 0
				or (
					json_extract(card, '$.layout') = 'flow'
					and exists (
						select 1 from json_each(card, '$.sketches') as s
						where json_extract(s.value, '$.status') is null
					)
				)
			)
		order by at`
}

export function cardsAnswered<T>(
	sql: Sql,
	where: CardsIn,
	limit = 10
): Array<T> {
	const { place, agent } = scope(where)
	return sql<T>`
		select * from message
		where (
				place = ${place}
				or place in (
					select 'thread:' || root from dm_thread where agent = ${agent}
				)
			)
			and card is not null and answer is not null
		order by at desc
		limit ${limit}`
}

// The count of cards waiting in each room, by its place, for the sidebar:
// each agent's room with its threads, and each of `shared`.
export const openCardCounts = (
	sql: Sql,
	shared: Array<SharedPlaceType>
): Record<string, number> =>
	Object.fromEntries([
		...roomKeys.map(
			(room) => [placeOf(room), cardsWaiting(sql, { room }).length] as const
		),
		...shared.map(
			(place) => [place, cardsWaiting(sql, { shared: place }).length] as const
		),
	])

// The conversation that posted a message, which hears what becomes of it,
// else the one of its place. A closed thread's conversation is left alone,
// and so is a closed side-thread's, whose helper brings its cards to its
// own room: what was for either goes to `memory`.
export function conversationOf(
	sql: Sql,
	message: { id: string; place: MessagePlaceType }
): RunKey {
	const run = sql<{ run: string | null }>`
		select run from message where id = ${message.id}`[0]?.run
	const dm = run ? dmOfRun(run) : null
	if (dm && dmThreadRow(sql, dm)?.closed_at) return MAIN_RUN
	const side = run ? threadOfRun(run) : null
	if (side) {
		const closed = sql<{ closed: string | null }>`
			select thread_closed_at as closed from message where id = ${side}`[0]
		if (!closed || closed.closed) return MAIN_RUN
	}
	return run ?? runOfPlace(message.place)
}
