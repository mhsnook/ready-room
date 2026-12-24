import type { RoutingType } from '../../shared/crew'
import type { ClefExample } from './clef'
import type { Sql } from './paintings'

// The room's `clef_decision` table: what CLEF suggested for each message the
// admin sent (`predicted`), what the message did (`final`), and the admin's
// correction. The rows where the admin overruled CLEF are its labels.

const EXAMPLES_SHOWN = 20

// The part of a routing that CLEF decides, with agents in a fixed order, so
// two labels compare equal as strings.
const labelOf = (routing: RoutingType) =>
	JSON.stringify({ kind: routing.kind, agents: routing.agents.toSorted() })

// `predicted` holds JSON null until CLEF answers. It equals no label, so the
// admin's pick is an example until CLEF is known to agree with it.
const UNANSWERED = 'null'

export function logDecision(
	sql: Sql,
	decision: {
		messageId: string
		text: string
		predicted: RoutingType | null
		routing: RoutingType
		at: string
	}
) {
	const { messageId, text, predicted, routing, at } = decision
	sql`insert into clef_decision (message_id, text, predicted, final, at)
		values (${messageId}, ${text}, ${predicted ? labelOf(predicted) : UNANSWERED},
			${labelOf(routing)}, ${at})`
}

export function logPrediction(
	sql: Sql,
	messageId: string,
	predicted: RoutingType
) {
	sql`
		update clef_decision set predicted = ${labelOf(predicted)}
		where message_id = ${messageId}`
}

export function logCorrection(
	sql: Sql,
	messageId: string,
	corrected: RoutingType
) {
	sql`
		update clef_decision set corrected = ${labelOf(corrected)}
		where message_id = ${messageId}`
}

// The latest messages the admin routed otherwise than CLEF, before or after
// sending, oldest first.
export const clefExamples = (sql: Sql): Array<ClefExample> =>
	sql<{ text: string; routing: string }>`
		select text, coalesce(corrected, final) as routing from clef_decision
		where corrected is not null or predicted != final
		order by at desc limit ${EXAMPLES_SHOWN}`
		.toReversed()
		.map((row) => ({
			text: row.text,
			routing: JSON.parse(row.routing) as ClefExample['routing'],
		}))
