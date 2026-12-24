import { displayName, type LeftoverToType } from './crew'

// A thread has lists, and a list has a type (docs/threads.md, "Lists"). The
// admin settles an item by giving it one of its type's outcomes; until then,
// an outcome on it is what an agent proposes.

// Each type's outcomes: `as` is their names, `to` one in full, as an item
// holds it.
type Outcomes = {
	leftovers: { as: 'todo' | 'open-item' | 'dropped'; to: LeftoverToType }
}

export type ListKey = keyof Outcomes
export type OutcomeOf<K extends ListKey> = Outcomes[K]['to']

type ListType<K extends ListKey> = {
	title: string
	// What each outcome means, in the order the agents read them.
	outcomes: Record<Outcomes[K]['as'], string>
	outcomeOf: (to: OutcomeOf<K>) => Outcomes[K]['as']
	// The outcome in full, as the app and the receipt name it.
	name: (to: OutcomeOf<K>) => string
	// Where an item goes when the thread closes and nobody settled it.
	unsettled: OutcomeOf<K>
	// What tells an agent about the list, ahead of its outcomes (listPrompt).
	prompt: string
}

export const listTypes: { [K in ListKey]: ListType<K> } = {
	leftovers: {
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
		unsettled: { dropped: true },
		prompt:
			'the leftovers, what is still to do once the thread closes, each with where it goes',
	},
}

export const listKeys = Object.keys(listTypes) as Array<ListKey>

export type ListItem<K extends ListKey> = { text: string; to: OutcomeOf<K> }
export type ThreadLists = { [K in ListKey]: Array<ListItem<K>> }
export type SettledItem = {
	[K in ListKey]: ListItem<K> & { list: K }
}[ListKey]

export const outcomesOf = <K extends ListKey>(list: K) =>
	Object.keys(listTypes[list].outcomes) as Array<Outcomes[K]['as']>

// The list and its outcomes in a sentence, for an agent.
export const listPrompt = (list: ListKey) => {
	const { prompt, outcomes } = listTypes[list]
	const ways = Object.entries(outcomes).map(
		([outcome, means]) => `"${outcome}", ${means}`
	)
	return `${prompt}: ${ways.slice(0, -1).join('; ')}; or ${ways.at(-1)}`
}
