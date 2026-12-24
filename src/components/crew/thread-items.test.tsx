import { readFileSync } from 'node:fs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	itemStates,
	outcomeText,
	type ItemStateType,
} from '../../../shared/item-outcomes'
import type { ParkedItemType, ProposalType } from '../../../shared/rituals'
import { ItemStateChip, ToDecide } from './item-state'
import { choiceOf, proposedDraft } from './outcome-fields'
import { ThreadItem } from './thread-items'

// The spec's ItemState, by the name the app gives each in `data-state`. An
// item not found yet has no row.
const SPEC_NAMES: Record<string, ItemStateType | null> = {
	Unfound: null,
	Waiting: 'waiting',
	Parked: 'parked',
	Filed: 'filed',
	FixedElsewhere: 'fixed-elsewhere',
	NotAnIssue: 'not-an-issue',
}

const specStates = () =>
	/type ItemState =([\s\S]+?)\n\n/
		.exec(readFileSync('spec/threads/items.spock', 'utf8'))![1]
		.split('\n')
		.flatMap((line) => /^\s*\| (\w+)/.exec(line)?.[1] ?? [])

const item = (extra: Partial<ParkedItemType> = {}): ParkedItemType => ({
	id: 41,
	project: 'tide',
	repo: 'example/tide',
	number: 33,
	prTitle: 'Ask once',
	prUrl: 'https://github.com/example/tide/pull/33',
	heading: 'After merging',
	text: 'Tick the dashboard',
	source: 'https://github.com/example/tide/pull/33',
	state: 'waiting',
	issue: null,
	proposal: null,
	thread: 'root',
	agent: 'product-1',
	at: '2026-12-01T10:00:00.000Z',
	updatedAt: '2026-12-01T10:00:00.000Z',
	...extra,
})

const proposal: ProposalType = {
	outcome: 'parked',
	issue: null,
	text: 'Tick the dashboard after the deploy',
	why: 'A one-time check.',
	by: 'product-1',
	draft: null,
}

const render = (children: ReactNode) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			{children}
		</QueryClientProvider>
	)
const text = (html: string) => html.replace(/<[^>]+>/g, '')

describe('an item in its thread', () => {
	it("has every state of the spec's ItemState, and no other", () => {
		expect(
			specStates()
				.map((variant) => SPEC_NAMES[variant])
				.filter((state) => state !== null)
				.toSorted()
		).toEqual([...itemStates].toSorted())
	})

	it.each(itemStates)('renders %s, with its chip', (state) => {
		const chip = render(<ItemStateChip state={state} issue={null} />)
		expect(chip).toContain(`data-state="${state}"`)
		expect(text(chip)).toBe(outcomeText({ state, issue: null }))
		const html = render(<ThreadItem item={item({ state })} open />)
		expect(html).toContain(`data-testid="thread-item" data-state="${state}"`)
		expect(text(html)).toContain('p#41')
		expect(html.includes('thread-item-settle')).toBe(state === 'waiting')
		expect(html.includes('thread-item-put-back')).toBe(state !== 'waiting')
	})

	it('offers nothing to change once the thread is closed', () => {
		const html = render(
			<ThreadItem item={item({ state: 'filed' })} open={false} />
		)
		expect(html).not.toContain('thread-item-put-back')
	})

	it('offers the proposal to accept, and an outcome to choose without one', () => {
		const proposed = render(<ThreadItem item={item({ proposal })} open />)
		expect(text(proposed)).toContain(
			'Miles proposes: Parked. A one-time check.'
		)
		expect(text(proposed)).toContain('Accept')
		expect(proposed).toContain('Tick the dashboard after the deploy</textarea>')
		const bare = render(<ThreadItem item={item()} open />)
		expect(text(bare)).toContain('Choose an outcome')
		expect(text(bare)).toContain('Settle')
	})
})

describe('the count of items to decide', () => {
	it('shows while there are any', () => {
		expect(text(render(<ToDecide count={3} />))).toBe('3 to decide')
		expect(render(<ToDecide count={0} />)).toBe('')
	})
})

describe('an outcome as the admin fills it in', () => {
	it('starts from the proposal, unless filing a draft accepts it', () => {
		expect(proposedDraft(item({ proposal }))).toEqual({
			outcome: 'parked',
			issue: '',
			text: 'Tick the dashboard after the deploy',
		})
		expect(
			proposedDraft(
				item({
					proposal: { ...proposal, outcome: 'filed', text: null, draft: 'c' },
				})
			)
		).toEqual({ outcome: null, issue: '', text: 'Tick the dashboard' })
	})

	it('is whole only with an outcome, and an issue where filed needs one', () => {
		const draft = { issue: '', text: 'Tick it' }
		expect(choiceOf({ ...draft, outcome: null })).toBeNull()
		expect(choiceOf({ ...draft, outcome: 'filed' })).toBeNull()
		for (const issue of ['nope', 'p#41']) {
			expect(choiceOf({ ...draft, outcome: 'filed', issue })).toBeNull()
		}
		expect(
			choiceOf({ ...draft, outcome: 'filed', issue: ' tide#40 ' })
		).toEqual({ outcome: 'filed', issue: 'tide#40', text: null })
		expect(choiceOf({ ...draft, outcome: 'fixed-elsewhere' })).toEqual({
			outcome: 'fixed-elsewhere',
			issue: null,
			text: null,
		})
		expect(choiceOf({ ...draft, outcome: 'parked' })).toEqual({
			outcome: 'parked',
			issue: null,
			text: 'Tick it',
		})
	})
})
