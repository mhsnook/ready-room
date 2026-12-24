import { readFileSync } from 'node:fs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { threadRows } from '@/lib/open-threads'
import type { CrewMessageType, ThreadType } from '../../../shared/crew'
import {
	ClosedReceipt,
	openFor,
	receiptCounts,
	type ReceiptStateType,
} from './closed-receipt'

const AT = '2026-12-01T10:00:00.000Z'

const message = (
	id: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: AT,
	author: 'product-2',
	authorName: 'Keiko',
	body: '',
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'thread:root',
	corrected: null,
	receipt: false,
	parent: 'root',
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

const root = message('root', {
	author: 'admin:u',
	body: 'Plan the streak screen, from [the plan](doc:3)',
	place: 'room:product-2',
	parent: null,
})

const replies = [
	message('a', { body: 'And [it again](doc:3), [the log](doc:4)' }),
	message('r', { receipt: true, body: 'one edit' }),
	message('c', {
		card: { kind: 'know', title: null, actions: [], ref: null },
	}),
]

const thread = (outcome: string | null): ThreadType => ({
	root,
	place: 'room:product-2',
	agent: 'product-2',
	members: ['product-2'],
	kind: 'compose',
	project: null,
	source: null,
	startedBy: 'admin:u',
	at: AT,
	closedAt: '2026-12-05T11:00:00.000Z',
	seenAt: null,
	title: 'Streak screen',
	brief: {
		context: null,
		goal: null,
		finishedWhen: [],
		adminTodos: [],
		learnings: [],
		outcome,
	},
	pullRequest: [],
})

const render = (outcome: string | null) => {
	const [row] = threadRows(
		{ threads: [thread(outcome)], favours: [], replies: { root: replies } },
		'admin:u',
		{}
	)
	return renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<ClosedReceipt row={row} linked={false} />
		</QueryClientProvider>
	)
}

const text = (html: string) => html.replace(/<[^>]+>/g, '')

const outcomes: Record<ReceiptStateType, string | null> = {
	wrapped: 'The streak screen shipped.',
	closed: null,
}

describe('the closed receipt', () => {
	it("has a state for each way the spec's thread was last closed", () => {
		const spec = readFileSync('spec/threads/lifecycle.spock', 'utf8')
		expect(spec).toMatch(/wrapped: Bool/)
		expect(Object.keys(outcomes).toSorted()).toEqual(['closed', 'wrapped'])
	})

	it.each(Object.keys(outcomes) as Array<ReceiptStateType>)(
		'renders %s',
		(state) => {
			const html = render(outcomes[state])
			expect(html).toContain(`data-state="${state}"`)
			expect(text(html)).toBe(
				[
					'Streak screen',
					'Open 4 days · 2 messages · 1 card · 2 documents',
					outcomes[state] ?? 'Closed without a wrap-up',
					'Reopen',
				].join('')
			)
		}
	)

	it('counts words, cards and each document once', () => {
		expect(receiptCounts([root, ...replies])).toEqual({
			messages: 2,
			cards: 1,
			documents: 2,
		})
	})

	it('says how long the thread was open', () => {
		expect(openFor(AT, '2026-12-01T10:30:00.000Z')).toBe('under an hour')
		expect(openFor(AT, '2026-12-01T13:10:00.000Z')).toBe('3 hours')
		expect(openFor(AT, '2026-12-05T11:00:00.000Z')).toBe('4 days')
	})
})
