import { messageHref } from '../../shared/crew'
import { stamp } from './briefing'
import { clip } from './steps'

// What an agent said lately in its other conversations: its own room and
// the shared rooms other than the one this run is in. Every run reads it, so
// it has hard caps.
export const ELSEWHERE_DAYS = 3
export const ELSEWHERE_PER_PLACE = 2
export const ELSEWHERE_LINE = 200
export const ELSEWHERE_MAX = 1500

export type ElsewherePlace = {
	name: string
	// The agent's own messages there, newest first.
	messages: Array<{ id: string; at: string; body: string }>
}

export function elsewhereText(places: Array<ElsewherePlace>): string | null {
	const blocks: Array<string> = []
	let length = 0
	for (const place of places) {
		const lines = place.messages
			.slice(0, ELSEWHERE_PER_PLACE)
			.toReversed()
			.map(
				(message) =>
					`- [${stamp(message.at)}, ${messageHref(message.id)}] ${clip(message.body.replace(/\s+/g, ' '), ELSEWHERE_LINE)}`
			)
		if (!lines.length) continue
		const block = `${place.name}:\n${lines.join('\n')}`
		if (length + block.length > ELSEWHERE_MAX) break
		blocks.push(block)
		length += block.length
	}
	if (!blocks.length) return null
	return [
		'## What you said elsewhere lately',
		`Your latest messages in your other conversations, from the last ${ELSEWHERE_DAYS} days. Each conversation is its own; what was said in your own room stays there unless the admin asks you to carry it, or it is plainly for the crew.`,
		...blocks,
	].join('\n\n')
}
