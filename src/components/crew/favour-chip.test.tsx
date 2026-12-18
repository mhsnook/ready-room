import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	chipState,
	chipStates,
	type ChipStateType,
	type FavourType,
} from '../../../shared/crew'
import { chipLabel, FavourChipFace } from './favour-chip'

// The chip states the spec's `view` names, as `Chip` lists them.
const specChips = () =>
	/type Chip = ([^\n]+)/
		.exec(readFileSync('spec/favours/proposed.spock', 'utf8'))![1]
		.split('|')
		.map((variant) => variant.trim())
		.filter((variant) => variant.startsWith('Chip'))
		.map((variant) => variant.slice('Chip'.length).toLowerCase())

// A favour in each state the chip shows.
const favours: Record<
	ChipStateType,
	Pick<FavourType, 'state' | 'turn' | 'closedBy' | 'helper'>
> = {
	refused: {
		state: 'refused',
		turn: null,
		closedBy: null,
		helper: 'command-2',
	},
	working: {
		state: 'open',
		turn: 'helper',
		closedBy: null,
		helper: 'command-2',
	},
	replied: {
		state: 'open',
		turn: 'asker',
		closedBy: null,
		helper: 'command-2',
	},
	done: {
		state: 'closed',
		turn: null,
		closedBy: 'answered',
		helper: 'command-2',
	},
	lapsed: {
		state: 'closed',
		turn: null,
		closedBy: 'lapsed',
		helper: 'command-2',
	},
	undelivered: {
		state: 'closed',
		turn: null,
		closedBy: 'undelivered',
		helper: 'command-2',
	},
	closed: {
		state: 'closed',
		turn: null,
		closedBy: 'thread',
		helper: 'command-2',
	},
}

describe('the favour chip', () => {
	it("shows every state of the spec's view, and no other", () => {
		expect(specChips()).toEqual([...chipStates])
	})

	it.each(chipStates)('renders %s', (state) => {
		const favour = favours[state]
		expect(chipState(favour)).toBe(state)
		const html = renderToStaticMarkup(
			<FavourChipFace
				favour={favour}
				replies={state === 'working' || state === 'refused' ? 0 : 2}
				unread={0}
				waiting={0}
				open={false}
				onToggle={state === 'refused' ? undefined : () => {}}
				onClose={favour.state === 'open' ? () => {} : undefined}
			/>
		)
		expect(html).toContain(`data-state="${state}"`)
		expect(html).toContain(chipLabel(state, favour))
		expect(html.includes('crew-favour-close')).toBe(favour.state === 'open')
	})

	it('says when a card in it waits on the admin', () => {
		const html = renderToStaticMarkup(
			<FavourChipFace
				favour={favours.working}
				replies={1}
				unread={1}
				waiting={1}
				open={false}
			/>
		)
		expect(html).toContain('Waiting on you')
		expect(html).toContain('1 new')
	})
})
