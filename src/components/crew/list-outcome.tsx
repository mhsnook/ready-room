import type { ReactNode } from 'react'
import {
	listTypes,
	type ListKey,
	type OutcomeOf,
} from '../../../shared/thread-lists'
import { CrewText } from './crew-parts'

// `proposed` is an outcome the item never got, on a card the thread moved
// past.
export const listOutcomeStates = ['waiting', 'settled', 'proposed'] as const
export type ListOutcomeState = (typeof listOutcomeStates)[number]

// The outcome of an item in a thread's list: its type's `picker` while it
// waits for the admin, and its name otherwise.
export function ListOutcome<K extends ListKey>({
	list,
	to,
	state,
	picker,
}: {
	list: K
	// Null while it waits with no proposal.
	to: OutcomeOf<K> | null
	state: ListOutcomeState
	picker: ReactNode
}) {
	const { name, outcomeOf } = listTypes[list]
	return (
		<div
			className={
				state === 'waiting' ? undefined : 'text-muted-foreground text-meta'
			}
			data-testid="list-outcome"
			data-state={state}
			data-key={to ? outcomeOf(to) : undefined}
		>
			{state === 'waiting' ? picker : to && <CrewText text={name(to)} />}
		</div>
	)
}
