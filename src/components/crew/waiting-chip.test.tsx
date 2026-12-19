import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	waitingStates,
	type WaitingOnType,
	type WaitingStateType,
} from '../../../shared/crew'
import { WaitingChip } from './waiting-chip'

// The spec's WaitingOn, by the name the chip gives each in `data-state`.
const SPEC_NAMES: Record<string, WaitingStateType> = {
	OnYou: 'you',
	OnAgent: 'working',
	NoAnswer: 'no-answer',
	Nothing: 'none',
}

const specStates = () =>
	/type WaitingOn =([^}]+?)\n\n/
		.exec(readFileSync('spec/threads/lifecycle.spock', 'utf8'))![1]
		.split('|')
		.map((variant) => variant.trim())
		.filter(Boolean)

const waiting: Record<WaitingStateType, WaitingOnType> = {
	you: { state: 'you', working: [] },
	working: { state: 'working', working: ['product-1', 'command-2'] },
	'no-answer': { state: 'no-answer', working: [] },
	none: { state: 'none', working: [] },
}

const text: Record<WaitingStateType, string> = {
	you: 'Waiting on you',
	working: 'Miles and Data working…',
	'no-answer': 'No answer',
	none: '',
}

describe('the waiting chip', () => {
	it("shows every state of the spec's waiting_on, and no other", () => {
		expect(
			specStates()
				.map((variant) => SPEC_NAMES[variant])
				.toSorted()
		).toEqual([...waitingStates].toSorted())
	})

	it.each(waitingStates)('renders %s', (state) => {
		const html = renderToStaticMarkup(<WaitingChip waiting={waiting[state]} />)
		expect(html).toContain(`data-state="${state}"`)
		expect(html.replace(/<[^>]+>/g, '')).toBe(text[state])
	})
})
