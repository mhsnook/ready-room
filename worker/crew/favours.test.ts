import { describe, expect, it } from 'vitest'
import { chipState } from '../../shared/crew'
import {
	askedFavour,
	FAVOUR_REPLIES,
	favourText,
	helperHears,
	step,
	type Favour,
	type FavourEvent,
} from './favours'

// The spec's LIMIT, so each trace below is a run of spec/favours/proposed.spock.
const LIMIT = 3

const BY = {
	asker: 'Asker',
	helper: 'Helper',
	limit: 'Limit',
	lapsed: 'Lapsed',
	answered: 'Answered',
	undelivered: 'Undelivered',
	thread: 'Thread',
	admin: 'Admin',
} as const

// Drives one favour through `step` and logs each step as the spec's action,
// for `spock trace` (the module_trace model) to check.
class Traced {
	favour: Favour | null = null
	wakes: Array<string> = []
	private cardWaiting = false
	private heard: 'InFavour' | 'InMemory' | null = null
	private lines = [line('State::init', [], null)]

	ask(from: 'room' | 'thread', refused = false) {
		this.favour = askedFavour(refused)
		this.log(
			refused
				? 'State::refused'
				: from === 'room'
					? 'State::ask_from_room'
					: 'State::ask_from_thread'
		)
		return this
	}

	// The helper brings the admin a card, and the admin answers it. The
	// module learns of a waiting card only when the helper's run ends.
	card() {
		this.cardWaiting = true
		this.log('State::helper_brings_card')
		return this
	}

	answerCard() {
		this.settleCard('State::admin_answers_card')
		return this
	}

	dismissCard() {
		this.settleCard('State::admin_dismisses_card')
		return this
	}

	apply(event: FavourEvent) {
		const name = action(event, this.favour!.posted)
		const result = step(
			this.favour!,
			event.type === 'turnEnded'
				? { ...event, cardWaiting: this.cardWaiting }
				: event,
			LIMIT
		)
		if (!result.ok) throw new Error(result.error)
		this.favour = result.favour
		if (result.wake) this.wakes.push(result.wake)
		this.log(...name)
		return this
	}

	trace() {
		return this.lines.join('\n') + '\n'
	}

	private settleCard(name: string) {
		this.cardWaiting = false
		this.heard = helperHears(this.favour!) ? 'InFavour' : 'InMemory'
		this.log(name)
	}

	private log(name: string, args: Array<boolean> = []) {
		this.lines.push(line(name, args, this.favour, this.heard))
	}
}

// A failed run that had posted heard the reply: the spec ends it as a run
// that ends.
function action(
	event: FavourEvent,
	posted: boolean
): [string, Array<boolean>?] {
	switch (event.type) {
		case 'post':
			return [`State::${event.side}_posts`, [event.close]]
		case 'turnEnded':
			return [
				`State::${event.side}_run_${event.side === 'asker' && event.failed && !posted ? 'fails' : 'ends'}`,
			]
		case 'threadClosed':
			return ['State::close_parent']
		case 'adminClose':
			return ['State::admin_closes']
	}
}

function line(
	name: string,
	args: Array<boolean>,
	favour: Favour | null,
	heard: string | null = null
) {
	const fav = !favour
		? 'NotAsked'
		: { open: 'Open', closed: 'Closed', refused: 'Refused' }[favour.state]
	const by = favour?.closedBy
		? BY[favour.closedBy as keyof typeof BY]
		: 'Nobody'
	return JSON.stringify({
		action: name,
		...(args.length ? { args } : {}),
		state: {
			fav,
			by,
			replies: favour?.replies ?? 0,
			...(heard ? { heard } : {}),
		},
	})
}

const traced = (name: string, run: Traced) =>
	expect(run.trace()).toMatchFileSnapshot(
		`../../spec/favours/traces/${name}.jsonl`
	)

const helperPosts = (close = false): FavourEvent => ({
	type: 'post',
	side: 'helper',
	close,
})
const askerPosts = (close = false): FavourEvent => ({
	type: 'post',
	side: 'asker',
	close,
})
const helperEnds: FavourEvent = { type: 'turnEnded', side: 'helper' }
const askerEnds: FavourEvent = { type: 'turnEnded', side: 'asker' }

describe('a favour', () => {
	it('ask_from_room and ask_from_thread: waits on the helper', async () => {
		const run = new Traced().ask('room')
		expect(run.favour).toMatchObject({ state: 'open', turn: 'helper' })
		expect(chipState({ ...run.favour!, closedBy: null })).toBe('working')
		await traced('ask-from-room', run)
		await traced('ask-from-thread', new Traced().ask('thread'))
	})

	it('refused: is kept, with nobody to wake', async () => {
		const run = new Traced().ask('room', true)
		expect(run.favour).toMatchObject({ state: 'refused', turn: null })
		expect(chipState(run.favour!)).toBe('refused')
		await traced('refused', run)
	})

	it('helper_posts and helper_run_ends: the asker hears the reply when the run ends', async () => {
		const run = new Traced().ask('room').apply(helperPosts())
		expect(run.wakes).toEqual([])
		run.apply(helperEnds)
		expect(run.wakes).toEqual(['asker'])
		expect(run.favour).toMatchObject({ turn: 'asker', posted: false })
		expect(chipState(run.favour!)).toBe('replied')
		await traced('reply', run)
	})

	it('helper_run_ends with no reply: lapses, and the asker is told', async () => {
		const run = new Traced().ask('thread').apply(helperEnds)
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'lapsed' })
		expect(run.wakes).toEqual(['asker'])
		expect(chipState(run.favour!)).toBe('lapsed')
		await traced('lapsed', run)
	})

	it('helper_brings_card and admin_answers_card: a waiting card keeps the turn, and its answer starts the next run', async () => {
		const run = new Traced().ask('room').card().apply(helperEnds)
		expect(run.favour).toMatchObject({ state: 'open', turn: 'helper' })
		expect(run.wakes).toEqual([])
		run.answerCard().apply(helperPosts()).apply(helperEnds)
		expect(run.favour).toMatchObject({ turn: 'asker' })
		expect(run.wakes).toEqual(['asker'])
		await traced('card', run)
	})

	it('admin_dismisses_card: starts the helper’s next run in the favour, as an answer does', async () => {
		const run = new Traced().ask('room').card().apply(helperEnds)
		expect(helperHears(run.favour!)).toBe(true)
		run.dismissCard().apply(helperEnds)
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'lapsed' })
		expect(run.wakes).toEqual(['asker'])
		await traced('card-dismissed', run)
	})

	it('admin_answers_card on the asker’s turn: goes to memory, and the favour goes on', async () => {
		const run = new Traced()
			.ask('room')
			.card()
			.apply(helperPosts())
			.apply(helperEnds)
		expect(helperHears(run.favour!)).toBe(false)
		run.answerCard()
		expect(run.favour).toMatchObject({ state: 'open', turn: 'asker' })
		run.apply(askerPosts()).apply(askerEnds)
		expect(helperHears(run.favour!)).toBe(true)
		expect(run.wakes).toEqual(['asker', 'helper'])
		await traced('card-on-askers-turn', run)
	})

	it('admin_answers_card once closed: goes to memory, also while the helper’s run goes on', async () => {
		const run = new Traced()
			.ask('room')
			.card()
			.apply({ type: 'adminClose' })
			.answerCard()
			.apply(helperEnds)
		expect(run.wakes).toEqual([])
		await traced('card-after-close', run)
	})

	it('helper_posts with close: the asker still hears the last reply', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts(true))
			.apply(helperEnds)
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'helper' })
		expect(run.wakes).toEqual(['asker'])
		expect(chipState(run.favour!)).toBe('done')
		await traced('helper-closes', run)
	})

	it('asker_posts and asker_run_ends: a follow-up wakes the helper', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply(askerPosts())
			.apply(askerEnds)
		expect(run.wakes).toEqual(['asker', 'helper'])
		expect(run.favour).toMatchObject({ turn: 'helper', replies: 2 })
		await traced('follow-up', run)
	})

	it('asker_run_ends with nothing to add: closes as answered', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply(askerEnds)
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'answered' })
		expect(run.wakes).toEqual(['asker'])
		await traced('answered', run)
	})

	it('asker_run_fails: closes as undelivered, and wakes nobody', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply({ type: 'turnEnded', side: 'asker', failed: true })
		expect(run.favour).toMatchObject({
			state: 'closed',
			closedBy: 'undelivered',
			turn: null,
		})
		expect(run.wakes).toEqual(['asker'])
		expect(chipState(run.favour!)).toBe('undelivered')
		await traced('undelivered', run)
	})

	it('asker_run_fails after a follow-up: hands the turn to the helper, as a run that ends would', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply(askerPosts())
			.apply({ type: 'turnEnded', side: 'asker', failed: true })
		expect(run.favour).toMatchObject({ state: 'open', turn: 'helper' })
		expect(run.wakes).toEqual(['asker', 'helper'])
		await traced('follow-up-then-fails', run)
	})

	it('asker_posts with close: wakes nobody', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply(askerPosts(true))
			.apply(askerEnds)
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'asker' })
		expect(run.wakes).toEqual(['asker'])
		await traced('asker-closes', run)
	})

	it('closes itself at the reply limit', async () => {
		const run = new Traced()
			.ask('room')
			.apply(helperPosts())
			.apply(helperEnds)
			.apply(askerPosts())
			.apply(askerEnds)
			.apply(helperPosts())
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'limit' })
		run.apply(helperEnds)
		expect(run.wakes).toEqual(['asker', 'helper', 'asker'])
		await traced('limit', run)
		expect(FAVOUR_REPLIES).toBe(10)
	})

	it('close_parent: closes it, and nobody is woken after', async () => {
		const run = new Traced()
			.ask('thread')
			.apply(helperPosts())
			.apply({ type: 'threadClosed' })
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'thread' })
		expect(chipState(run.favour!)).toBe('closed')
		run.apply(helperEnds)
		expect(run.wakes).toEqual([])
		await traced('thread-closes', run)
	})

	it('close_parent after the helper closed it: the asker is not woken in the closed thread', async () => {
		const run = new Traced()
			.ask('thread')
			.apply(helperPosts(true))
			.apply({ type: 'threadClosed' })
			.apply(helperEnds)
		expect(run.favour).toMatchObject({ closedBy: 'helper' })
		expect(run.wakes).toEqual([])
		await traced('thread-closes-after', run)
	})

	it('admin_closes: closes an open one, and refuses a closed one', async () => {
		const run = new Traced().ask('room').apply({ type: 'adminClose' })
		expect(run.favour).toMatchObject({ state: 'closed', closedBy: 'admin' })
		expect(step(run.favour!, { type: 'adminClose' })).toEqual({
			ok: false,
			error: 'That favour is closed.',
		})
		await traced('admin-closes', run)
	})

	it('takes a post only from the side whose turn it is, and only while open', () => {
		const asked = askedFavour(false)
		expect(step(asked, askerPosts())).toMatchObject({ ok: false })
		const closed = step(asked, { type: 'adminClose' })
		expect(closed.ok && step(closed.favour, helperPosts())).toMatchObject({
			ok: false,
			error: 'That favour is closed.',
		})
	})

	it('ignores the end of a run whose turn it is not', () => {
		const asked = askedFavour(false)
		expect(step(asked, askerEnds)).toEqual({
			ok: true,
			favour: asked,
			wake: null,
		})
	})
})

describe("a favour's briefing", () => {
	it('gives the helper the note and the replies, and nothing of where it was asked', () => {
		const text = favourText({
			asker: 'command-1',
			at: '2026-12-01T11:00:00Z',
			note: {
				id: 'f',
				at: '2026-12-01T11:00:00Z',
				author: 'command-1',
				authorName: 'Janeway',
				body: 'We ship Friday. How many users signed up this week?',
				images: [],
				routing: null,
				card: null,
				answer: null,
				place: 'room:command-1',
				corrected: null,
				receipt: false,
				parent: null,
				github: null,
				wokenBy: null,
				pick: null,
			},
			unread: { since: false, messages: [] },
		})
		expect(text).toContain('## This favour')
		expect(text).toContain('Capt Janeway asked you for a favour')
		expect(text).toContain('Janeway: We ship Friday.')
		expect(text).toContain('reply_to_favour')
		expect(text).toContain(
			'a run that ends without one closes the favour, unless a card you brought here still waits on the admin'
		)
		expect(text).not.toContain('own room')
	})
})
