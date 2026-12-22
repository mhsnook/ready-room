import {
	fauxAssistantMessage,
	fauxProvider,
	fauxToolCall,
	type FauxContentBlock,
	type FauxResponseFactory,
	type JsonObject,
	type Message,
} from '@earendil-works/pi-ai'

// A stand-in for every crew model, for the end-to-end tests on the dev
// server (CREW_FAUX_MODEL in vite.config.ts; never set in production). It
// answers from the input that woke the run: each `faux <tool> <json>` in it,
// up to the end of its line, becomes a call to that tool, and a card's answer is
// acknowledged with post_to_room, so a test sees which conversation heard it.
export function fauxCrewProvider(modelIds: Array<string>) {
	const faux = fauxProvider({
		provider: 'cloudflare',
		// With `reasoning`, Flue passes each run's thinking level on, and the
		// `effort` directive can report it.
		models: [...new Set(modelIds)].map((id) => ({ id, reasoning: true })),
	})
	// The faux provider takes one queued response per call, and conversations
	// in one isolate can call at once, so the queue is kept well ahead.
	const respond: FauxResponseFactory = async (context, options) => {
		faux.appendResponses([respond])
		const ms = fauxWait(context.messages)
		if (ms) await new Promise((resolve) => setTimeout(resolve, ms))
		return fauxAssistantMessage(fauxReply(context.messages, options?.reasoning))
	}
	faux.setResponses(Array.from({ length: 32 }, () => respond))
	return faux.provider
}

// Anywhere in a line, since a signal can lead the text it relays with its own
// words. A directive inside another's JSON is that one's argument.
const DIRECTIVE = /faux (\w+) (\{.*\})/g
const directivesIn = (input: string) =>
	[...input.matchAll(DIRECTIVE)].map(([, name, args]) => ({ name, args }))
const ANSWER = /<crew-answer[^>]*>([\s\S]*?)<\/crew-answer>/

const textOf = (message: Message) =>
	typeof message.content === 'string'
		? message.content
		: message.content
				.flatMap((part) => (part.type === 'text' ? [part.text] : []))
				.join('\n')

// A directive that does not parse fails the run with itself in the error,
// which the run log keeps and the e2e helpers print.
function argumentsOf(name: string, args: string) {
	try {
		return JSON.parse(args) as JsonObject
	} catch (error) {
		throw new Error(
			`The scripted model cannot read "faux ${name} ${args}": ${String(error)}`,
			{ cause: error }
		)
	}
}

// The inputs since the model last spoke, or null once its tools have
// answered. The briefing quotes earlier messages, directives included, so it
// never counts as input.
function freshInput(messages: Array<Message>) {
	const fresh = messages.slice(
		messages.findLastIndex((message) => message.role === 'assistant') + 1
	)
	if (fresh.some((message) => message.role === 'toolResult')) return null
	return fresh
		.filter((message) => message.role === 'user')
		.map(textOf)
		.filter((text) => !text.trimStart().startsWith('<crew-context'))
		.join('\n')
}

// `faux wait {"ms": 3000}` holds the reply that long, so a test can act
// while the run is going, before its tool calls.
export function fauxWait(messages: Array<Message>) {
	const wait = directivesIn(freshInput(messages) ?? '').find(
		({ name }) => name === 'wait'
	)
	return wait ? Number(argumentsOf(wait.name, wait.args).ms) : 0
}

export function fauxReply(
	messages: Array<Message>,
	effort?: string
): string | Array<FauxContentBlock> {
	const input = freshInput(messages)
	if (input === null) return 'Done.'
	const calls = directivesIn(input)
		.filter(({ name }) => name !== 'wait')
		.map(({ name, args }) =>
			name === 'effort'
				? effortPost(argumentsOf(name, args), effort)
				: fauxToolCall(name, argumentsOf(name, args))
		)
	if (calls.length) return calls
	const answer = ANSWER.exec(input)?.[1].trim()
	if (answer) {
		return [
			fauxToolCall('post_to_room', {
				body: `Heard: ${answer.split('\n')[0]}`,
			}),
		]
	}
	return 'Noted.'
}

// `faux effort {"tag": "..."}` posts the thinking level the run asked for.
const effortPost = (args: JsonObject, effort: string | undefined) =>
	fauxToolCall('post_to_room', {
		body: `Effort ${typeof args.tag === 'string' ? args.tag : '?'}: ${effort ?? 'none'}`,
	})
