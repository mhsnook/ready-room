import { describe, expect, it } from 'vitest'
import { itemStates, type ItemStateType } from '../../shared/item-outcomes'
import {
	foundIn,
	step,
	type ItemEvent,
	type ItemLife,
	type ItemThread,
} from './thread-items'

const MILES = 'product-1'
const MEMBERS = [MILES]
const CARD = 'card-1'

// The spec's ItemState, by the name stored on the row. Unfound has no row.
const SPEC_NAMES: Record<ItemStateType, string> = {
	waiting: 'Waiting',
	'not-an-issue': 'NotAnIssue',
	'fixed-elsewhere': 'FixedElsewhere',
	filed: 'Filed',
	parked: 'Parked',
}
const SPEC_THREAD = { open: 'Open', closed: 'Closed' } as const

type Key = 'x' | 'y'
const IDS = { x: 1, y: 2 } as const

const choice = (outcome: Exclude<ItemStateType, 'waiting'>) => ({
	outcome,
	issue: outcome === 'filed' ? 'sunlo#40' : null,
})

// A pull request's items, driven through `step`, and the thread that owns
// them. Each line logs the spec's state, for `spock trace` (the module_trace
// model of items.spock) to check.
class Traced {
	thread: ItemThread = null
	items = new Map<Key, ItemLife>()
	private drafted = new Set<Key>()
	private lines: Array<string> = []

	constructor() {
		this.log('State::init', [], 'Room')
	}

	prCloses(found: Array<Key>, hasLine = true) {
		if (!found.length) {
			return this.log('State::pr_closes_with_nothing_new', [], 'Room')
		}
		if (!this.thread && hasLine) this.thread = 'open'
		for (const key of found) {
			this.items.set(key, {
				id: IDS[key],
				state: foundIn(this.thread),
				issue: null,
				text: `Item ${key}`,
				proposal: null,
			})
		}
		return this.log('State::pr_closes', [hasLine], 'Room')
	}

	proposes(key: Key) {
		this.take(key, {
			type: 'propose',
			by: MILES,
			members: MEMBERS,
			choice: choice('fixed-elsewhere'),
			why: 'Done in the next one.',
		})
		return this.log('State::agent_proposes', [key], 'Agent')
	}

	drafts(key: Key) {
		this.take(key, {
			type: 'draft',
			by: MILES,
			members: MEMBERS,
			card: CARD,
			why: 'For the epic.',
		})
		this.drafted.add(key)
		return this.log('State::agent_drafts', [key], 'Agent')
	}

	files(key: Key) {
		this.take(key, { type: 'file', issue: 'sunlo#40' })
		this.drafted.delete(key)
		return this.log('State::admin_files', [key], 'Admin')
	}

	dismissesDraft(key: Key) {
		const replaced = this.items.get(key)?.proposal?.draft !== CARD
		this.take(key, { type: 'dismissDraft', card: CARD })
		this.drafted.delete(key)
		return this.log('State::admin_dismisses_draft', [key, replaced], 'Admin')
	}

	settles(key: Key, outcome: Exclude<ItemStateType, 'waiting'>) {
		this.take(key, { type: 'settle', choice: choice(outcome) })
		return this.log('State::admin_settles', [key, SPEC_NAMES[outcome]], 'Admin')
	}

	putsBack(key: Key) {
		this.take(key, { type: 'putBack' })
		return this.log('State::admin_puts_back', [key], 'Admin')
	}

	marks(key: Key, outcome: Exclude<ItemStateType, 'waiting'>) {
		this.take(key, { type: 'mark', choice: choice(outcome) })
		return this.log('State::agent_marks', [key, SPEC_NAMES[outcome]], 'Agent')
	}

	closes(chosen?: Partial<Record<Key, Exclude<ItemStateType, 'waiting'>>>) {
		for (const key of this.items.keys()) {
			const outcome = chosen?.[key]
			this.take(key, {
				type: 'closeThread',
				choice: outcome && choice(outcome),
			})
		}
		this.thread = 'closed'
		return this.log(
			chosen ? 'State::admin_wraps_up' : 'State::admin_closes',
			[],
			'Admin'
		)
	}

	reopens() {
		this.thread = 'open'
		return this.log('State::admin_reopens', [], 'Admin')
	}

	states() {
		return [...this.items.values()].map((item) => item.state)
	}

	trace() {
		return `${this.lines.join('\n')}\n`
	}

	private take(key: Key, event: ItemEvent) {
		const stepped = step(this.items.get(key)!, this.thread, event)
		if (!stepped.ok) throw new Error(stepped.error)
		this.items.set(key, stepped.item)
	}

	private log(
		action: string,
		args: Array<string | boolean>,
		actor: 'Room' | 'Admin' | 'Agent'
	) {
		const keys = Object.keys(IDS) as Array<Key>
		this.lines.push(
			JSON.stringify({
				action,
				...(args.length ? { args } : {}),
				state: {
					thread: this.thread ? SPEC_THREAD[this.thread] : 'NoThread',
					items: keys.map((key) => {
						const item = this.items.get(key)
						return [key, item ? SPEC_NAMES[item.state] : 'Unfound']
					}),
					proposed: keys.filter((key) => this.items.get(key)?.proposal),
					drafted: [...this.drafted],
					actor,
				},
			})
		)
		return this
	}
}

const traced = (name: string, run: Traced) =>
	expect(run.trace()).toMatchFileSnapshot(
		`../../spec/threads/item-traces/${name}.jsonl`
	)

describe("a pull request's items", () => {
	it('pr_closes: new items wait in the open thread, and nothing new opens none', async () => {
		const run = new Traced().prCloses([])
		expect(run.thread).toBeNull()
		run.prCloses(['x'])
		expect(run.thread).toBe('open')
		run.prCloses([]).prCloses(['y'])
		expect(run.states()).toEqual(['waiting', 'waiting'])
		await traced('pr-closes', run)
	})

	it('pr_closes: go on the list without a line to open a thread under, or once it is closed', async () => {
		const noLine = new Traced().prCloses(['x'], false)
		expect(noLine.thread).toBeNull()
		expect(noLine.states()).toEqual(['parked'])
		await traced('pr-closes-without-a-line', noLine)

		const closed = new Traced()
			.prCloses(['x'])
			.settles('x', 'not-an-issue')
			.closes()
			.prCloses(['y'])
		expect(closed.states()).toEqual(['not-an-issue', 'parked'])
		await traced('pr-closes-after-the-thread', closed)
	})

	it('agent_proposes and admin_settles: only the admin settles, and can change their mind', async () => {
		const run = new Traced().prCloses(['x', 'y']).proposes('x').proposes('x')
		expect(run.states()).toEqual(['waiting', 'waiting'])
		run.settles('x', 'fixed-elsewhere').settles('y', 'parked')
		expect(run.items.get('x')?.proposal).toBeNull()
		run.settles('x', 'filed').putsBack('x').settles('x', 'not-an-issue')
		expect(run.states()).toEqual(['not-an-issue', 'parked'])
		await traced('settle', run)
	})

	it('agent_drafts, admin_files and admin_dismisses_draft: filing the draft settles what it covers', async () => {
		const run = new Traced().prCloses(['x', 'y']).drafts('x').drafts('y')
		expect(run.items.get('x')?.proposal).toMatchObject({
			outcome: 'filed',
			issue: null,
			draft: CARD,
		})
		run.settles('y', 'not-an-issue').files('x').files('y')
		expect(run.items.get('x')).toMatchObject({
			state: 'filed',
			issue: 'sunlo#40',
		})
		expect(run.items.get('y')?.state).toBe('not-an-issue')
		await traced('file-a-draft', run)

		const dismissed = new Traced()
			.prCloses(['x', 'y'])
			.drafts('x')
			.drafts('y')
			.proposes('y')
			.dismissesDraft('x')
			.dismissesDraft('y')
		expect(dismissed.items.get('x')?.proposal).toBeNull()
		expect(dismissed.items.get('y')?.proposal?.draft).toBeNull()
		await traced('dismiss-a-draft', dismissed)
	})

	it('admin_closes: what waits goes on the list, where an agent can mark it and a draft can still file it', async () => {
		const run = new Traced()
			.prCloses(['x', 'y'])
			.drafts('x')
			.proposes('y')
			.closes()
		expect(run.states()).toEqual(['parked', 'parked'])
		expect(run.items.get('y')?.proposal).toBeNull()
		run.files('x').marks('y', 'fixed-elsewhere')
		expect(run.states()).toEqual(['filed', 'fixed-elsewhere'])
		await traced('close', run)
	})

	it('admin_wraps_up and admin_reopens: what waits gets the outcome on the card, and stays settled', async () => {
		const run = new Traced()
			.prCloses(['x', 'y'])
			.settles('x', 'filed')
			.closes({ x: 'parked', y: 'fixed-elsewhere' })
		expect(run.states()).toEqual(['filed', 'fixed-elsewhere'])
		run.reopens()
		expect(run.states()).toEqual(['filed', 'fixed-elsewhere'])
		run.putsBack('y').closes({})
		expect(run.states()).toEqual(['filed', 'parked'])
		await traced('wrap-up', run)
	})
})

const item = (state: ItemStateType): ItemLife => ({
	id: 41,
	state,
	issue: null,
	text: 'Tick the dashboard',
	proposal: null,
})

const propose = (by: string): ItemEvent => ({
	type: 'propose',
	by,
	members: MEMBERS,
	choice: { outcome: 'parked', text: 'Tick it after the deploy' },
	why: 'A one-time check.',
})

describe('step', () => {
	it("refuses a proposal from outside the thread, or for an item that doesn't wait", () => {
		expect(step(item('waiting'), 'open', propose('product-2'))).toEqual({
			ok: false,
			status: 409,
			error: 'You are not in the thread p#41 waits in.',
		})
		for (const state of itemStates.filter((one) => one !== 'waiting')) {
			expect(step(item(state), 'open', propose(MILES))).toMatchObject({
				ok: false,
			})
		}
	})

	it('lets an agent settle only what is on the list', () => {
		const mark: ItemEvent = {
			type: 'mark',
			choice: { outcome: 'not-an-issue' },
		}
		expect(step(item('waiting'), 'open', mark)).toMatchObject({
			ok: false,
			error: expect.stringContaining('propose_outcomes') as string,
		})
		expect(step(item('filed'), 'open', mark)).toMatchObject({ ok: false })
		expect(step(item('parked'), null, mark)).toMatchObject({
			ok: true,
			item: { state: 'not-an-issue' },
		})
	})

	it('puts an item back only into an open thread', () => {
		for (const thread of ['closed', null] as const) {
			expect(step(item('parked'), thread, { type: 'putBack' })).toMatchObject({
				ok: false,
				error: 'The thread p#41 came from is not open: park it instead.',
			})
		}
	})

	it('keeps an issue only where the outcome takes one, and a rewording only when parked', () => {
		const settle = (choice: Extract<ItemEvent, { type: 'settle' }>['choice']) =>
			step(item('waiting'), 'open', { type: 'settle', choice })
		expect(
			settle({ outcome: 'fixed-elsewhere', issue: 'sunlo#7', text: 'Other' })
		).toMatchObject({
			item: { issue: 'sunlo#7', text: 'Tick the dashboard' },
		})
		expect(
			settle({ outcome: 'parked', issue: 'sunlo#7', text: 'Other' })
		).toMatchObject({ item: { issue: null, text: 'Other' } })
	})
})
