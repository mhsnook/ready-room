import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	receiptStates,
	type CrewMessageType,
	type ReceiptStateType,
} from '../../../shared/crew'
import {
	ClosedReceiptFace,
	openFor,
	threadCounts,
	type ReceiptFacts,
} from './closed-receipt'

const facts = (state: ReceiptStateType): ReceiptFacts => ({
	state,
	title: 'Streak screen',
	openFor: '4 days',
	counts: { messages: 12, cards: 1, documents: 2 },
	outcome: state === 'wrapped' ? 'The streak screen shipped.' : null,
})

const text = (html: string) => html.replace(/<[^>]+>/g, '')

const message = (
	id: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: '2026-12-01T10:00:00.000Z',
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

describe('the closed receipt', () => {
	it("has a state for each way the spec's thread was last closed", () => {
		const spec = readFileSync('spec/threads/lifecycle.spock', 'utf8')
		expect(spec).toMatch(/wrapped: Bool/)
		expect([...receiptStates].toSorted()).toEqual(['closed', 'wrapped'])
	})

	it.each(receiptStates)('renders %s', (state) => {
		const html = renderToStaticMarkup(
			<ClosedReceiptFace
				facts={facts(state)}
				read={null}
				busy={false}
				onReopen={() => {}}
				rootId="root"
			/>
		)
		expect(html).toContain(`data-state="${state}"`)
		expect(text(html)).toBe(
			[
				'Streak screen',
				'Open 4 days · 12 messages · 1 card · 2 documents',
				state === 'wrapped'
					? 'The streak screen shipped.'
					: 'Closed without a wrap-up',
				'Reopen',
			].join('')
		)
	})

	it('counts words, cards and each document once', () => {
		expect(
			threadCounts(message('root', { body: 'See [the plan](doc:3)' }), [
				message('a', { body: 'And [it again](doc:3), [the log](doc:4)' }),
				message('r', { receipt: true, body: 'one edit' }),
				message('c', {
					card: { kind: 'know', title: null, actions: [], ref: null },
				}),
			])
		).toEqual({ messages: 2, cards: 1, documents: 2 })
	})

	it('says how long the thread was open', () => {
		const at = '2026-12-01T10:00:00.000Z'
		expect(openFor(at, '2026-12-01T10:30:00.000Z')).toBe('under an hour')
		expect(openFor(at, '2026-12-01T13:10:00.000Z')).toBe('3 hours')
		expect(openFor(at, '2026-12-05T11:00:00.000Z')).toBe('4 days')
	})
})
