import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { listKeys, listTypes } from '../../../shared/thread-lists'
import { ListOutcome } from './list-outcome'

const MEMBERS = ['product-1', 'product-2'] as const

describe.each(listKeys)('the outcome of an item in %s', (list) => {
	const { choices, name, outcomeOf } = listTypes[list]
	const render = (to: ReturnType<typeof choices>[number], settled: boolean) =>
		renderToStaticMarkup(
			<ListOutcome
				list={list}
				text="Announce it"
				to={to}
				members={MEMBERS}
				settled={settled}
				onChoose={() => {}}
			/>
		)

	it.each(choices(MEMBERS).map((to) => [name(to), to] as const))(
		'renders %s, to pick while it waits and to read once settled',
		(label, to) => {
			const waiting = render(to, false)
			expect(waiting).toContain('data-state="waiting"')
			expect(waiting).toContain('role="combobox"')
			const settled = render(to, true)
			expect(settled).toContain('data-state="settled"')
			expect(settled).not.toContain('role="combobox"')
			for (const html of [waiting, settled]) {
				expect(html).toContain(`data-key="${outcomeOf(to)}"`)
				expect(html.replaceAll('&#x27;', "'")).toContain(label)
			}
		}
	)
})
