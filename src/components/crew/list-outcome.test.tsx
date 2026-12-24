import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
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
	pullRequest: [
		['Not an issue', { as: 'not-an-issue' }],
		['Fixed elsewhere', { as: 'fixed-elsewhere' }],
		['Filed as tide#40', { as: 'filed', ref: 'tide#40' }],
		['Parked', { as: 'parked' }],
	],
}

function check<K extends ListKey>(list: K) {
	const { outcomeOf } = listTypes[list]

	it('is every outcome of the type, and no other', () => {
		expect(shown[list].map(([, to]) => outcomeOf(to))).toEqual(outcomesOf(list))
	})

	it.each<[string, OutcomeOf<K>]>(shown[list])(
		'renders %s in every state, to pick only while it waits',
		(name, to) => {
			for (const state of listOutcomeStates) {
				const html = renderToStaticMarkup(
					<QueryClientProvider client={new QueryClient()}>
						<ListOutcome list={list} to={to} state={state} picker="Pick" />
					</QueryClientProvider>
				)
				expect(html).toContain(`data-state="${state}"`)
				expect(html).toContain(`data-key="${outcomeOf(to)}"`)
				expect(html.replaceAll('&#x27;', "'").replace(/<[^>]+>/g, '')).toBe(
					state === 'waiting' ? 'Pick' : name
				)
			}
		}
	)
}

it('has no outcome to name while it waits with no proposal', () => {
	const html = renderToStaticMarkup(
		<ListOutcome list="pullRequest" to={null} state="waiting" picker="Pick" />
	)
	expect(html).toContain('data-state="waiting"')
	expect(html).not.toContain('data-key')
	expect(html).toContain('Pick')
})

describe('the outcome of a leftover', () => check('leftovers'))
describe("the outcome of a pull request's item", () => check('pullRequest'))
