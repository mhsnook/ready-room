import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	listKeys,
	listTypes,
	outcomesOf,
	type ListKey,
	type OutcomeOf,
} from '../../../shared/thread-lists'
import { ListOutcome, listOutcomeStates } from './list-outcome'

// One of each type's outcomes, and the name it shows.
const shown: { [K in ListKey]: Array<[string, OutcomeOf<K>]> } = {
	leftovers: [
		["Miles's to-dos", { agent: 'product-1', as: 'todo' }],
		["Miles's open items", { agent: 'product-1', as: 'open-item' }],
		['Dropped', { dropped: true }],
	],
}

describe.each(listKeys)('the outcome of an item in %s', (list) => {
	const { outcomeOf } = listTypes[list]

	it('is every outcome of the type, and no other', () => {
		expect(shown[list].map(([, to]) => outcomeOf(to))).toEqual(outcomesOf(list))
	})

	it.each(shown[list])(
		'renders %s in every state, to pick only while it waits',
		(name, to) => {
			for (const state of listOutcomeStates) {
				const html = renderToStaticMarkup(
					<ListOutcome list={list} to={to} state={state} picker="Pick" />
				)
				expect(html).toContain(`data-state="${state}"`)
				expect(html).toContain(`data-key="${outcomeOf(to)}"`)
				expect(html.replaceAll('&#x27;', "'")).toContain(
					`>${state === 'waiting' ? 'Pick' : name}<`
				)
			}
		}
	)
})
