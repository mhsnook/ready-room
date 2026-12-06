import {
	placeOf,
	roomKeys,
	type MessagePlaceType,
	type SharedPlaceType,
} from '../../shared/crew'
import type { Sql } from './paintings'
import { MAIN_RUN, runOfPlace, threadOfRun, type RunKey } from './runs'
import { threadRow } from './threads'

// Cards wait in a room together with the threads in it, or in one thread
// (`thread:<root>`), since a card lands where the run that brought it was
// talking (placeForRun). A thread's place is never a thread's, so for one
// thread the second clause matches nothing.

// Cards that wait on the admin's answer: one with actions, or a flow with a
// step not yet approved. A card with no actions (know, brief) asks nothing.
export function cardsWaiting<T>(sql: Sql, place: MessagePlaceType): Array<T> {
	return sql<T>`
		select * from message
		where (
				place = ${place}
				or place in (
					select 'thread:' || root from thread where place = ${place}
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
	place: MessagePlaceType,
	limit = 10
): Array<T> {
	return sql<T>`
		select * from message
		where (
				place = ${place}
				or place in (
					select 'thread:' || root from thread where place = ${place}
				)
			)
			and card is not null and answer is not null
		order by at desc
		limit ${limit}`
}

// The count of cards waiting in each room, by its place, for the sidebar:
// each agent's room with its threads, and each of `shared` with its threads.
export const openCardCounts = (
	sql: Sql,
	shared: Array<SharedPlaceType>
): Record<string, number> =>
	Object.fromEntries(
		[...roomKeys.map(placeOf), ...shared].map((place) => [
			place,
			cardsWaiting(sql, place).length,
		])
	)

// The conversation that posted a message, which hears what becomes of it,
// else the one of its place. A closed thread's conversation is left alone:
// what was for it goes to `memory`.
export function conversationOf(
	sql: Sql,
	message: { id: string; place: MessagePlaceType }
): RunKey {
	const run = sql<{ run: string | null }>`
		select run from message where id = ${message.id}`[0]?.run
	const thread = run ? threadOfRun(run) : null
	if (thread) {
		const row = threadRow(sql, thread)
		if (!row || row.closed_at) return MAIN_RUN
	}
	return run ?? runOfPlace(message.place)
}
