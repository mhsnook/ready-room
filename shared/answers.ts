import { isCrewKey, type CrewKey, type CrewMessageType } from './crew'

// The agents' messages that answer `question`, the admin's message, when two
// or more agents answered it; otherwise null. An answer is a message whose
// run the question woke, so an agent that posted twice counts once.
export function sideBySideAnswers(
	question: CrewMessageType,
	messages: ReadonlyArray<CrewMessageType>
): Array<CrewMessageType> | null {
	if (isCrewKey(question.author)) return null
	const answers = messages.filter(
		(message) =>
			message.wokenBy === question.id &&
			isCrewKey(message.author) &&
			!message.receipt &&
			!message.card
	)
	return answerers(answers).length >= 2 ? answers : null
}

// The agents that wrote `answers`, each once, in order.
export const answerers = (
	answers: ReadonlyArray<CrewMessageType>
): Array<CrewKey> => [
	...new Set(answers.flatMap((a) => (isCrewKey(a.author) ? [a.author] : []))),
]

// One admin message and the answers two or more agents gave to it.
export type SideBySideType = {
	question: CrewMessageType
	answers: Array<CrewMessageType>
}

// Every answer in a timeline that has others beside it, by the answer's id.
export function sideBySide(
	messages: ReadonlyArray<CrewMessageType>
): Map<string, SideBySideType> {
	const byQuestion = new Map<string, Array<CrewMessageType>>()
	for (const message of messages) {
		if (!message.wokenBy) continue
		byQuestion.set(message.wokenBy, [
			...(byQuestion.get(message.wokenBy) ?? []),
			message,
		])
	}
	const groups = new Map<string, SideBySideType>()
	for (const question of messages) {
		const candidates = byQuestion.get(question.id)
		const answers = candidates && sideBySideAnswers(question, candidates)
		if (!answers) continue
		for (const answer of answers) {
			groups.set(answer.id, { question, answers })
		}
	}
	return groups
}
