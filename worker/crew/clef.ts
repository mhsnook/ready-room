import { z } from 'zod'
import {
	crew,
	displayName,
	everyoneTo,
	replyTo,
	type CrewKey,
	type RoutingType,
} from '../../shared/crew'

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

// A "reply" example names no agent: who wrote last differs each time.
const describeRouting = ({ kind, agents }: ClefExample['routing']) =>
	kind === 'room' || kind === 'reply' ? kind : `${kind}: ${agents.join(', ')}`

// The request for Cloudflare's Clef decision model. `model` is the selector
// the API wants ("clef" or "clef-flash"). The admin's corrections go in the
// state, as the decisions to follow.
export function clefRequest(
	model: string,
	text: string,
	active: Array<CrewKey>,
	examples: Array<ClefExample>,
	// The message @mentions everyone, so the only question is who answers.
	everyone = false,
	// The agent that wrote last where the message is, if any, whom "reply"
	// wakes.
	lastSpeaker: CrewKey | null = null
) {
	const questions: Record<string, ClefQuestion> = {}
	if (!everyone) {
		questions.kind = {
			type: 'choice',
			instructions:
				'This is a message from a founder in a team chat with AI agents. What should happen to it? When unsure whether it needs an answer now, choose "room". Follow the admin_corrections in the state where a message is like one of them.',
			criteria: {
				...(lastSpeaker
					? {
							reply: `It answers or follows up on what ${displayName(lastSpeaker)} last said here, and is for ${displayName(lastSpeaker)}.`,
						}
					: {}),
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
			// A reply example teaches nothing when reply is not a choice.
			admin_corrections: examples
				.filter(
					(example) =>
						example.routing.kind !== 'reply' || (lastSpeaker && !everyone)
				)
				.map((example) => ({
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

// Anything that is not a "reply", a "route" or an "everyone" becomes
// "room", which wakes nobody. A reply wakes `lastSpeaker`. A route wakes the
// one agent Clef thinks most likely, however unsure, since no agent passes
// messages on; the admin corrects it under the message. With `everyone`,
// the message @mentioned everyone, and each agent Clef says it needs wakes.
export function readClefReply(
	reply: unknown,
	active: Array<CrewKey>,
	everyone = false,
	lastSpeaker: CrewKey | null = null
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
	if (kind === 'reply' && lastSpeaker) return replyTo(lastSpeaker, 'model')
	if (kind !== 'route') return room
	const agent = Choice.safeParse(answers.agent).data
	const chosen =
		active.length === 1
			? active[0]
			: active.find((key) => key === agent?.choice)
	return chosen ? { kind: 'route', agents: [chosen], by: 'model' } : room
}

export type ClefOutcome = 'posted' | 'silent'

// What became of a message for an agent it woke. The run records it when it
// finishes, but a streamed answer is saved when its turn ends, after that,
// so "posted" replaces an earlier "silent", and "silent" replaces nothing.
export function withOutcome(
	outcomes: Record<string, string>,
	agent: CrewKey,
	outcome: ClefOutcome
): Record<string, string> {
	return outcome === 'silent' && outcomes[agent]
		? outcomes
		: { ...outcomes, [agent]: outcome }
}
