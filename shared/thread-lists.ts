import type { z } from 'zod'
import { displayName, LeftoverToSchema, type CrewKey } from './crew'

// A thread has lists, and a list has a type (docs/threads.md, "Lists"). The
// admin settles an item by giving it one of its type's outcomes; until then,
// an outcome on it is what an agent proposes.
type ListType<To, As extends string> = {
	title: string
	// Each outcome, with what it means, in the order the agents read them.
	outcomes: Record<As, string>
	outcomeOf: (to: To) => As
	// The outcome in full, as the app and the receipt name it.
	name: (to: To) => string
	// What the admin picks from, in a thread with these members.
	choices: (members: ReadonlyArray<CrewKey>) => Array<To>
	// Where an item goes when the thread closes and nobody settled it.
	unsettled: To
	// What tells an agent about the list, ahead of its outcomes (listPrompt).
	prompt: string
}

const listType = <To, As extends string>(
	_to: z.ZodType<To>,
	type: ListType<To, As>
) => type

export const listTypes = {
	leftovers: listType(LeftoverToSchema, {
		title: 'Leftovers',
		outcomes: {
			todo: "on a member's to-do list",
			'open-item': "among a member's items open with the admin",
			dropped: 'kept nowhere',
		},
		outcomeOf: (to) => ('agent' in to ? to.as : 'dropped'),
		name: (to) =>
			'agent' in to
				? `${displayName(to.agent)}'s ${to.as === 'todo' ? 'to-dos' : 'open items'}`
				: 'Dropped',
		choices: (members) => [
			...members.flatMap((agent) => [
				{ agent, as: 'todo' as const },
				{ agent, as: 'open-item' as const },
			]),
			{ dropped: true as const },
		],
		unsettled: { dropped: true },
		prompt:
			'the leftovers, what is still to do once the thread closes, each with where it goes',
	}),
}

export type ListKey = keyof typeof listTypes
export const listKeys = Object.keys(listTypes) as Array<ListKey>
export type OutcomeOf<K extends ListKey> = (typeof listTypes)[K]['unsettled']

export type ListItem<K extends ListKey> = { text: string; to: OutcomeOf<K> }
export type ThreadLists = { [K in ListKey]: Array<ListItem<K>> }
export type ChosenOutcomes = { [K in ListKey]: ReadonlyArray<OutcomeOf<K>> }
export type SettledItem = {
	[K in ListKey]: ListItem<K> & { list: K }
}[ListKey]

export const emptyLists: ThreadLists = { leftovers: [] }

export const outcomesOf = <K extends ListKey>(list: K) =>
	Object.keys(listTypes[list].outcomes) as Array<
		keyof (typeof listTypes)[K]['outcomes']
	>

// The list and its outcomes in a sentence, for an agent.
export const listPrompt = (list: ListKey) => {
	const { prompt, outcomes } = listTypes[list]
	const ways = Object.entries(outcomes).map(
		([outcome, means]) => `"${outcome}", ${means}`
	)
	return `${prompt}: ${ways.slice(0, -1).join('; ')}; or ${ways.at(-1)}`
}
