import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	wrapUpAnswers,
	wrapUpState,
	wrapUpStates,
	type CrewMessageType,
	type WrapUpAnswerType,
	type WrapUpStateType,
	type WrapUpType,
} from '../../../shared/crew'
import type { ParkedItemType } from '../../../shared/rituals'
import { parkedQuery } from '@/lib/rituals'
import { CardResolved } from './card-fold'
import { WrapUpBody, wrapUpOutcome } from './wrap-up-card'

const AT = '2026-12-01T10:00:00.000Z'

const wrapUp: WrapUpType = {
	finishedWhen: [
		{ text: 'Layouts picked', done: true },
		{ text: 'Shipped', done: false },
	],
	learnings: [
		{
			text: 'Ask for two layouts',
			by: 'product-2',
			target: { agent: 'product-2' },
			keep: true,
		},
		{
			text: 'Streaks reset at midnight',
			by: 'product-2',
			target: { project: 'sunlo' },
			keep: true,
		},
	],
	leftovers: [
		{ text: 'Announce it', to: { agent: 'product-1', as: 'todo' } },
		{ text: 'Old palette', to: { dropped: true } },
	],
}

const card = (answer: WrapUpAnswerType | null): CrewMessageType => ({
	id: 'w1',
	at: AT,
	author: 'product-2',
	authorName: 'Keiko',
	body: 'The streak screen shipped.',
	images: [],
	routing: null,
	card: {
		kind: 'wrap-up',
		title: 'Ready to wrap',
		actions: [],
		ref: null,
		wrapUp,
	},
	answer: answer && {
		actionId: answer,
		label: wrapUpAnswers[answer],
		by: 'Ada',
		at: AT,
	},
	place: 'thread:root',
	corrected: null,
	receipt: false,
	parent: 'root',
	github: null,
	wokenBy: null,
	pick: null,
})

const render = (answer: WrapUpAnswerType | null) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<WrapUpBody message={card(answer)} wrapUp={wrapUp} />
		</QueryClientProvider>
	)

const text = (html: string) =>
	html.replace(/<[^>]+>/g, '').replaceAll('&#x27;', "'")

// One answer for each state, and what its folded line says.
const shown: Record<WrapUpStateType, [WrapUpAnswerType | null, RegExp | null]> =
	{
		waiting: [null, null],
		'kept-working': ['keep-working', /^Kept working, .+$/],
		closed: ['close', /^Closed, .+ · 2 learnings kept · 1 leftover to Miles$/],
		withdrawn: ['withdrawn', /^Withdrawn: the thread went on$/],
	}

describe('the wrap-up card', () => {
	it('has a state for each way it is answered, and no other', () => {
		const answers = [
			null,
			...Object.keys(wrapUpAnswers),
		] as Array<WrapUpAnswerType | null>
		expect(
			[
				...new Set(answers.map((answer) => wrapUpState(card(answer).answer))),
			].toSorted()
		).toEqual([...wrapUpStates].toSorted())
	})

	it.each(wrapUpStates)('renders %s', (state) => {
		const [answer, folded] = shown[state]
		const html = render(answer)
		expect(html).toContain(`data-state="${state}"`)
		for (const words of [
			'The streak screen shipped.',
			'Layouts picked',
			"Keiko's memory",
			"sunlo's rules",
			'Announce it',
		]) {
			expect(text(html)).toContain(words)
		}
		const message = card(answer)
		if (folded) {
			expect(wrapUpOutcome(message.answer!, wrapUp)).toMatch(folded)
		}
	})

	it('offers its answers and its ticks only while it waits', () => {
		const waiting = text(render(null))
		expect(waiting).toContain('Close thread')
		expect(waiting).toContain('Keep working')
		expect(render(null).match(/checked=""/g)).toHaveLength(2)
		expect(wrapUpOutcome(card('closed').answer!, wrapUp)).toMatch(
			/^Closed, .+, without this wrap-up$/
		)
		expect(wrapUpOutcome(card('replaced').answer!, wrapUp)).toBe(
			'Replaced by a later wrap-up'
		)
	})

	const items = (client: QueryClient, answer: WrapUpAnswerType | null) => {
		const message = card(answer)
		const decided: WrapUpType = {
			...wrapUp,
			items: [
				{
					id: 41,
					text: 'Tick the dashboard',
					state: 'fixed-elsewhere',
					issue: null,
				},
			],
		}
		return renderToStaticMarkup(
			<QueryClientProvider client={client}>
				<CardResolved value={!!answer}>
					<WrapUpBody message={message} wrapUp={answer ? decided : wrapUp} />
				</CardResolved>
			</QueryClientProvider>
		)
	}

	it('asks for an outcome for each item of the thread that waits, and shows what each got', () => {
		const client = new QueryClient()
		const item: ParkedItemType = {
			id: 41,
			project: 'tide',
			repo: 'example/tide',
			number: 33,
			prTitle: 'Ask once',
			prUrl: 'https://github.com/example/tide/pull/33',
			heading: null,
			text: 'Tick the dashboard',
			source: 'https://github.com/example/tide/pull/33',
			state: 'waiting',
			issue: null,
			proposal: null,
			thread: 'root',
			agent: 'product-1',
			at: AT,
			updatedAt: AT,
		}
		client.setQueryData(parkedQuery().queryKey, [
			item,
			{ ...item, id: 42, text: 'Settled', state: 'filed', issue: 'tide#1' },
			{ ...item, id: 43, text: 'Elsewhere', thread: 'other' },
		])
		const waiting = items(client, null)
		expect(text(waiting)).toContain('Still to decide')
		expect(text(waiting)).toContain('Tick the dashboard')
		expect(text(waiting)).toContain('Park it')
		expect(text(waiting)).not.toContain('Settled')
		expect(text(waiting)).not.toContain('Elsewhere')

		const closed = items(client, 'close')
		expect(text(closed)).toContain('Decided at close')
		expect(closed).toContain('data-state="fixed-elsewhere"')
		expect(text(closed)).not.toContain('Still to decide')
	})
})
