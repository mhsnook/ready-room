import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PullRequestItemType } from '../../../shared/crew'
import { draftOf, outcomeOf } from './outcome-picker'
import { ThreadItem, ToDecide } from './thread-items'

const item = (
	extra: Partial<PullRequestItemType> = {}
): PullRequestItemType => ({
	id: 41,
	text: 'Tick the dashboard',
	heading: 'After merging',
	source: 'https://github.com/example/tide/pull/33',
	to: null,
	proposal: null,
	...extra,
})
const proposal = {
	to: { as: 'parked', text: 'Tick it after the deploy' },
	why: 'A one-time check.',
	by: 'product-1',
} as const

const render = (children: ReactNode) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			{children}
		</QueryClientProvider>
	)
const text = (html: string) => html.replace(/<[^>]+>/g, '')
const show = (extra: Partial<PullRequestItemType> = {}, open = true) =>
	render(<ThreadItem root="root" item={item(extra)} open={open} />)

describe('an item in its thread', () => {
	it('waits for an outcome, or for the admin to accept the one proposed', () => {
		const bare = show()
		expect(bare).toContain('data-testid="thread-item" data-state="waiting"')
		expect(text(bare)).toContain('p#41')
		expect(text(bare)).toContain('Choose an outcome')
		expect(text(bare)).toContain('Settle')
		const proposed = show({ proposal })
		expect(text(proposed)).toContain(
			'Miles proposes: Parked. A one-time check.'
		)
		expect(proposed).toContain('Tick it after the deploy</textarea>')
		expect(text(proposed)).toContain('Accept')
	})

	it.each([
		{ as: 'not-an-issue' },
		{ as: 'fixed-elsewhere' },
		{ as: 'filed', ref: 'tide#40' },
		{ as: 'parked' },
	] as const)('is settled as $as, to change only while it is open', (to) => {
		const open = show({ to })
		expect(open).toContain(`data-testid="thread-item" data-state="${to.as}"`)
		expect(open).toContain('thread-item-change')
		expect(open).not.toContain('thread-item-settle')
		expect(show({ to }, false)).not.toContain('thread-item-change')
	})
})

describe('the count of items to decide', () => {
	it('shows while there are any', () => {
		const pullRequest = [item(), item({ to: { as: 'parked' } })]
		expect(text(render(<ToDecide thread={{ pullRequest }} />))).toBe(
			'1 to decide'
		)
		expect(render(<ToDecide thread={{ pullRequest: [] }} />)).toBe('')
	})
})

describe('an outcome as the admin fills it in', () => {
	it('is whole only with an outcome, and a reference where filed needs one', () => {
		const draft = draftOf('Tick it', null)
		expect(outcomeOf(draft)).toBeNull()
		for (const ref of ['', 'nope', 'p#41']) {
			expect(outcomeOf({ ...draft, as: 'filed', ref })).toBeNull()
		}
		expect(outcomeOf({ ...draft, as: 'filed', ref: ' tide#40 ' })).toEqual({
			as: 'filed',
			ref: 'tide#40',
		})
		expect(outcomeOf({ ...draft, as: 'fixed-elsewhere' })).toEqual({
			as: 'fixed-elsewhere',
		})
		expect(outcomeOf({ ...draft, as: 'parked' })).toEqual({
			as: 'parked',
			text: 'Tick it',
		})
	})
})
