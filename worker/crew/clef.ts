import { z } from 'zod'
import {
	crew,
	displayName,
	everyoneTo,
	type CrewKey,
	type RoutingType,
} from '../../shared/crew'

// Below this, Clef cannot tell who should answer, and the message stays in
// the room for the admin to send on.
const ROUTE_CONFIDENCE = 0.5
// At or above this, a message to everyone wakes the agent.
const WAKE_PROBABILITY = 0.5

export type ClefExample = {
	text: string
	routing: Pick<RoutingType, 'kind' | 'agents'>
}

type ClefQuestion =
	| { type: 'noul'; instructions: string }
	| { type: 'choice'; instructions: string; criteria: Record<string, string> }

const describeAgent = (key: CrewKey) =>
	`${displayName(key)}, ${crew[key].title}, who looks after: ${crew[key].looksAfter.join('; ')}`

const describeRouting = ({ kind, agents }: ClefExample['routing']) =>
	kind === 'room' ? 'room' : `${kind}: ${agents.join(', ')}`

// The request for Cloudflare's Clef decision model. `model` is the selector
// the API wants ("clef" or "clef-flash"). The admin's corrections go in the
// state, as the decisions to follow.
export function clefRequest(
	model: string,
	text: string,
	active: Array<CrewKey>,
	examples: Array<ClefExample>,
	// The message @mentions everyone, so the only question is who answers.
	everyone = false
) {
	const questions: Record<string, ClefQuestion> = {}
	if (!everyone) {
		questions.kind = {
			type: 'choice',
			instructions:
				'This is a message from a founder in a team chat with AI agents. What should happen to it? When unsure whether it needs an answer now, choose "room". Follow the admin_corrections in the state where a message is like one of them.',
			criteria: {
				route:
					'It asks a question, gives an instruction, or needs an answer now, from one agent.',
				everyone:
					'It is written to the whole team, as in "hey everyone", "hi all", "team," or "everyone:".',
				room: 'It is a note, a thought, an update, or context. Nobody answers now.',
			},
		}
	}
	if (active.length > 1) {
		questions.agent = {
			type: 'choice',
			instructions:
				'If one agent should answer this message, which one? Pick the agent whose work it is about.',
			criteria: Object.fromEntries(
				active.map((key) => [key, describeAgent(key)])
			),
		}
	}
	for (const key of active) {
		questions[`wake.${key}`] = {
			type: 'noul',
			instructions: `Does this message need an answer now from ${describeAgent(key)}?`,
		}
	}
	return {
		model,
		state: {
			message: text,
			admin_corrections: examples.map((example) => ({
				message: example.text,
				decision: describeRouting(example.routing),
			})),
		},
		questions,
	}
}

const Noul = z.object({ type: z.literal('noul'), noul: z.number() })
const Choice = z.object({
	type: z.literal('choice'),
	choice: z.string(),
	confidence: z.number(),
})
const ClefReply = z.object({ answers: z.record(z.string(), z.unknown()) })

// Anything that is not a "route" or an "everyone" becomes "room", which
// wakes nobody. A route wakes one agent: when Clef cannot tell which, the
// message stays in the room, since no agent passes messages on. With
// `everyone`, the
// message @mentioned everyone, and each agent Clef says it needs wakes.
export function readClefReply(
	reply: unknown,
	active: Array<CrewKey>,
	everyone = false
): RoutingType {
	const room: RoutingType = { kind: 'room', agents: [], by: 'model' }
	const parsed = ClefReply.safeParse(reply)
	if (!parsed.success) return room
	const { answers } = parsed.data
	const kind = everyone
		? 'everyone'
		: Choice.safeParse(answers.kind).data?.choice
	if (kind === 'everyone') {
		return everyoneTo(
			active.filter(
				(key) =>
					(Noul.safeParse(answers[`wake.${key}`]).data?.noul ?? 0) >=
					WAKE_PROBABILITY
			),
			'model'
		)
	}
	if (kind !== 'route') return room
	const agent = Choice.safeParse(answers.agent).data
	const named = active.find((key) => key === agent?.choice)
	const chosen =
		active.length === 1
			? active[0]
			: named && (agent?.confidence ?? 0) >= ROUTE_CONFIDENCE
				? named
				: null
	return chosen ? { kind: 'route', agents: [chosen], by: 'model' } : room
}
