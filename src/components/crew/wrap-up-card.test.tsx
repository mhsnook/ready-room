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
import { WrapUpCardFace } from './wrap-up-card'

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
			<WrapUpCardFace
				message={card(answer)}
				wrapUp={wrapUp}
				members={['product-2', 'product-1']}
				projects={[{ key: 'sunlo', name: 'Sunlo' }]}
				choices={{
					keep: [true, false],
					leftovers: wrapUp.leftovers.map((leftover) => leftover.to),
				}}
				onChoices={() => {}}
				onAnswer={() => {}}
				busy={false}
			/>
		</QueryClientProvider>
	)

const text = (html: string) =>
	html.replace(/<[^>]+>/g, '').replaceAll('&#x27;', "'")

// One answer for each state, and what its line says.
const shown: Record<WrapUpStateType, [WrapUpAnswerType | null, Array<string>]> =
	{
		waiting: [
			null,
			[
				'Ready to wrap',
				'The streak screen shipped.',
				'Layouts picked',
				"Keiko's memory",
				'the rules of sunlo',
				'Announce it',
				'Close thread',
				'Keep working',
			],
		],
		'kept-working': ['keep-working', ['Kept working, ']],
		closed: [
			'close',
			['Closed, ', ' · 2 learnings kept · 1 leftover to Miles'],
		],
		withdrawn: ['withdrawn', ['Withdrawn: the thread went on']],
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
		const [answer, says] = shown[state]
		const html = render(answer)
		expect(html).toContain(`data-state="${state}"`)
		for (const words of says) expect(text(html)).toContain(words)
	})

	it("shows the ticks the admin set, and the room's answers as their own line", () => {
		expect(render(null).match(/checked=""/g)).toHaveLength(1)
		expect(text(render('replaced'))).toBe('Replaced by a later wrap-up')
		expect(text(render('closed'))).toMatch(/^Closed, .+, without this wrap-up$/)
	})
})
