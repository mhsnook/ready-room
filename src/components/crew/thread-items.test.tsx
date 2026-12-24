import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CrewMessageType, PullRequestItemType } from '../../../shared/crew'
import { parkedStates } from '../../../shared/pull-request-items'
import {
	draftOf,
	outcomeOf,
	OutcomePicker,
	problemWith,
	type OutcomeDraft,
} from './outcome-picker'
import { renderOnPage, textOf } from './router.fixture'
import { ThreadItem, ToDecide, ToDecideLink } from './thread-items'

const item = (
	extra: Partial<PullRequestItemType> = {}
): PullRequestItemType => ({
	id: 41,
	text: 'Tick the dashboard',
	heading: 'After merging',
	source: 'https://github.com/example/tide/pull/33',
	to: null,
	listed: null,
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
const show = (extra: Partial<PullRequestItemType> = {}, open = true) =>
	render(<ThreadItem root="root" item={item(extra)} open={open} />)

describe('an item in its thread', () => {
	it('waits for an outcome, or for the admin to accept the one proposed', () => {
		const bare = show()
		expect(bare).toContain('data-testid="thread-item" data-state="waiting"')
		expect(textOf(bare)).toContain('p#41')
		expect(textOf(bare)).toContain('Choose an outcome')
		expect(textOf(bare)).toContain('Settle')
		const proposed = show({ proposal })
		expect(textOf(proposed)).toContain(
			'Miles proposes: Parked. A one-time check.'
		)
		expect(proposed).toContain('Tick it after the deploy</textarea>')
		expect(textOf(proposed)).toContain('Accept')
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
		expect(open).not.toContain('thread-item-cancel')
	})

	it.each(parkedStates)('shows it as %s on the parked list', (state) => {
		const issue = state === 'filed' ? 'tide#40' : null
		const html = show({ to: { as: 'parked' }, listed: { state, issue } })
		expect(html).toContain(
			`data-testid="thread-item-listed" data-state="${state}"`
		)
		expect(textOf(html)).toContain(
			{
				waiting: 'Waiting on the list',
				done: 'Done on the list',
				dropped: 'Dropped on the list',
				filed: 'Filed as tide#40 on the list',
			}[state]
		)
	})

	it('links to the GitHub draft that holds it, until it is settled', async () => {
		const draft = (extra: Partial<PullRequestItemType>) =>
			renderOnPage(
				<ThreadItem root="root" item={item(extra)} open draftCard="card" />
			)
		expect(await draft({})).toContain('data-testid="thread-item-draft"')
		expect(await draft({ to: { as: 'parked' } })).not.toContain(
			'thread-item-draft'
		)
	})
})

describe('the count of items to decide', () => {
	it('shows while there are any', () => {
		const pullRequest = [item(), item({ to: { as: 'parked' } })]
		expect(textOf(render(<ToDecide thread={{ pullRequest }} />))).toBe(
			'1 to decide'
		)
		expect(render(<ToDecide thread={{ pullRequest: [] }} />)).toBe('')
	})

	it("links to the first in its room's sidebar", async () => {
		const thread = {
			place: 'project:tide' as const,
			root: { id: 'root' } as CrewMessageType,
			pullRequest: [item({ id: 40, to: { as: 'parked' } }), item()],
		}
		const html = await renderOnPage(<ToDecideLink thread={thread} />)
		expect(html).toContain('href="/project/tide?thread=root&amp;item=41"')
		expect(textOf(html)).toContain('1 to decide')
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

	it('says why it is not whole, under the field', () => {
		const picker = (draft: OutcomeDraft) =>
			render(<OutcomePicker id={41} draft={draft} onChange={() => {}} />)
		const draft = draftOf('Tick it', null)
		expect(problemWith(draft)).toBeNull()
		expect(picker(draft)).not.toContain('item-outcome-problem')
		for (const [wrong, why] of [
			[{ ...draft, as: 'filed' }, 'An issue is project#123'],
			[{ ...draft, as: 'fixed-elsewhere', ref: 'nope' }, 'An issue is'],
			[{ ...draft, as: 'parked', text: ' ' }, 'needs some wording'],
		] as const) {
			const html = picker(wrong)
			expect(html).toContain('aria-invalid="true"')
			expect(textOf(html)).toContain(why)
		}
		const whole = picker({ ...draft, as: 'filed', ref: 'tide#40' })
		expect(whole).toContain('aria-invalid="false"')
		expect(whole).not.toContain('item-outcome-problem')
	})
})
