import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CrewMessageType } from '../../../shared/crew'
import {
	answerOutcome,
	cardPhase,
	cardOpen,
	cardStates,
	CardShell,
	type CardStateType,
} from './card-fold'

const message = (over: Partial<CrewMessageType>): CrewMessageType => ({
	id: 'm1',
	at: '2026-12-01T10:00:00.000Z',
	author: 'product-1',
	authorName: 'Miles',
	body: 'Shall we ship it?',
	images: [],
	routing: null,
	card: {
		kind: 'decide',
		title: 'Ship it?',
		actions: [{ id: 'yes', label: 'Yes' }],
		ref: null,
	},
	answer: null,
	place: 'room:product-1',
	corrected: null,
	receipt: false,
	parent: null,
	github: null,
	wokenBy: null,
	pick: null,
	...over,
})

const answer = {
	actionId: 'dismiss',
	label: 'Dismiss',
	by: 'Sam',
	at: '2026-12-01T10:05:00.000Z',
}

const split = (state: CardStateType) => {
	const [phase, fold] = state.split('-') as [
		'waiting' | 'notice' | 'resolved',
		string,
	]
	return { phase, open: fold === 'open' }
}

const render = (state: CardStateType) =>
	renderToStaticMarkup(
		<CardShell
			{...split(state)}
			kind="decide"
			label="Your call · on hold"
			title="Ship it?"
			outcome={state.startsWith('resolved') ? 'Dismissed · Sam, 10:05' : null}
			danger={false}
			extras={<span data-testid="extras" />}
		>
			<p data-testid="body">The whole card</p>
		</CardShell>
	)

const outcome = (over: Partial<typeof answer> & { url?: string }) => {
	const { what, who } = answerOutcome({ ...answer, ...over })
	return `${what} · ${who}`
}

describe('the card fold', () => {
	it('reaches every state and no other', () => {
		const reached = new Set<string>()
		for (const phase of ['waiting', 'notice', 'resolved'] as const)
			for (const current of [true, false])
				for (const arrivesFolded of [true, false])
					for (const byHand of [null, true, false])
						reached.add(
							`${phase}-${cardOpen(phase, current, arrivesFolded, byHand) ? 'open' : 'folded'}`
						)
		expect([...reached].toSorted()).toEqual([...cardStates].toSorted())
	})

	it('reads the phase from the card', () => {
		expect(cardPhase(message({}))).toBe('waiting')
		expect(cardPhase(message({ answer }))).toBe('resolved')
		expect(
			cardPhase(
				message({ card: { kind: 'know', title: null, actions: [], ref: null } })
			)
		).toBe('notice')
	})

	it('opens the newest waiting card, folds it once the conversation moves on, and folds what no longer waits', () => {
		expect(cardOpen('waiting', true, false, null)).toBe(true)
		expect(cardOpen('waiting', false, false, null)).toBe(false)
		expect(cardOpen('notice', true, false, null)).toBe(true)
		expect(cardOpen('notice', true, true, null)).toBe(false)
		expect(cardOpen('resolved', true, false, null)).toBe(false)
		expect(cardOpen('resolved', true, false, true)).toBe(true)
		expect(cardOpen('waiting', true, false, false)).toBe(false)
	})

	it('says what was decided, by whom', () => {
		expect(outcome({})).toMatch(/^Dismissed · Sam, /)
		expect(outcome({ actionId: 'do', label: 'Do it' })).toMatch(
			/^Chose “Do it” · Sam, /
		)
		expect(
			outcome({
				actionId: 'file',
				label: 'Filed acme/app#12',
				url: 'https://example.test/12',
			})
		).toMatch(/^Filed acme\/app#12 · Sam, /)
	})

	it.each(cardStates)('renders %s', (state) => {
		const html = render(state)
		const open = state.endsWith('-open')
		expect(html).toContain(`data-state="${state}"`)
		expect(html.includes('data-testid="body"')).toBe(open)
		expect(html.includes('data-testid="extras"')).toBe(open)
		expect(html.includes('Waiting on you')).toBe(state.startsWith('waiting'))
		expect(html.includes('Dismissed · Sam')).toBe(state === 'resolved-folded')
		expect(html).toContain(open ? 'Fold: ' : 'Open: ')
		expect(html).toContain(`aria-expanded="${open}"`)
	})
})
