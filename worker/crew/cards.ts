import {
	isThreadPlace,
	placeOf,
	waitsOnAdmin,
	threadPlace,
	roomKeys,
	type CrewKey,
	type CrewMessageType,
	type MessagePlaceType,
	type SharedPlaceType,
} from '../../shared/crew'
import {
	favourOf,
	favourPlacesForMemory,
	favourPlacesIn,
	favourRow,
	helperHears,
} from './favours'
import type { Sql } from './paintings'
import {
	favourOfRun,
	MAIN_RUN,
	runOfPlace,
	threadOfRun,
	type RunKey,
} from './runs'
import { threadRow } from './threads'

// The places whose cards count in `place`: itself, and the threads and
// favours that live there, since a card lands where the run that brought it
// was talking (placeForRun). Nothing lives in a thread, so for
// `thread:<root>` it is only itself.
function placesIn(sql: Sql, place: MessagePlaceType): Array<string> {
	return [
		place,
		...sql<{
			root: string
		}>`select root from thread where place = ${place}`.map((row) =>
			threadPlace(row.root)
		),
		...(isThreadPlace(place) ? [] : favourPlacesIn(sql, place)),
	]
}

// Cards that wait on the admin's answer: one with actions, or a flow with a
// step not yet approved. A card with no actions (know, brief) asks nothing.
export const cardsWaiting = <T>(sql: Sql, place: MessagePlaceType) =>
	waitingIn<T>(sql, placesIn(sql, place))

function waitingIn<T>(
	sql: Sql,
	places: Array<string>,
	author: string | null = null
): Array<T> {
	return sql<T>`
		select * from message
		where place in (select value from json_each(${JSON.stringify(places)}))
			and (${author} is null or author = ${author})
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

export const cardsAnswered = <T>(
	sql: Sql,
	place: MessagePlaceType,
	limit = 10
) => answeredIn<T>(sql, placesIn(sql, place), limit)

// The cards `helper` brought in favours that are answered to its `memory`
// (conversationOf), not where they wait: those where it is the asker's turn,
// and those closed since `since`.
export function favourCardsForMemory<T>(
	sql: Sql,
	helper: CrewKey,
	since: string
): Array<T> {
	const places = favourPlacesForMemory(sql, helper, since)
	return [
		...waitingIn<T>(sql, places, helper),
		...answeredIn<T>(sql, places, 10, helper),
	]
}

function answeredIn<T>(
	sql: Sql,
	places: Array<string>,
	limit: number,
	author: string | null = null
): Array<T> {
	return sql<T>`
		select * from message
		where place in (select value from json_each(${JSON.stringify(places)}))
			and (${author} is null or author = ${author})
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
// else the one of its place. A closed thread's conversation is left alone, and
// so is a favour's unless it is the helper's turn: what was for it goes to
// `memory`.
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
	const favour = run ? favourOfRun(run) : null
	if (favour) {
		const row = favourRow(sql, favour)
		if (!row || !helperHears(favourOf(row))) return MAIN_RUN
	}
	return run ?? runOfPlace(message.place)
}

// Whether an open favour waits on this card, on its helper's turn. Whatever
// ends that wait wakes the helper, even a dismissal or an approval, which are
// only a note elsewhere: nothing else would move the favour.
export const holdsFavour = (sql: Sql, message: CrewMessageType) =>
	waitsOnAdmin(message) && favourOfRun(conversationOf(sql, message)) !== null

// The GitHub cards `agent` drafted in the run `run` since it began. Another
// of its conversations running at the same time keeps its own count.
export const githubDraftsInRun = (
	sql: Sql,
	agent: CrewKey,
	run: RunKey,
	since: string
) =>
	sql<{ drafts: number }>`
		select count(*) as drafts from message
		where author = ${agent} and run = ${run} and at >= ${since}
			and json_extract(card, '$.kind') = 'github'`[0].drafts
