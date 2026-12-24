import { describe, expect, it } from 'vitest'
import {
	lastWord,
	runIn,
	stageOf,
	threadPlace,
	threadStage,
	waitingOn,
	waitsOnAdmin,
	wrapUpAnswers,
	wrapUpState,
	type AgentStatusType,
	type BriefEditType,
	type CrewMessageType,
	type PullRequestItemType,
	type ThreadBriefType,
	type WaitingOnType,
} from '../../shared/crew'
import {
	listPrompt,
	type OutcomeOf,
	type SettledItem,
	type ThreadLists,
} from '../../shared/thread-lists'
import type { ItemOutcomeType } from '../../shared/pull-request-items'
import { settledStatus } from './runs'
import {
	step,
	type Stepped,
	type ThreadEvent,
	type ThreadLife,
} from './thread-lifecycle'

// The spec's two members.
const MEMBERS = { a: 'product-1', b: 'product-2' } as const
type Member = keyof typeof MEMBERS
type Leftover = OutcomeOf<'leftovers'>
// The spec's two outcomes.
const SENT: Leftover = { agent: 'product-1', as: 'todo' }
const DROPPED: Leftover = { dropped: true }
const emptyLists: ThreadLists = { leftovers: [], pullRequest: [] }
const outcomeIn = (items: ReadonlyArray<{ to: Leftover }>) =>
	items.length ? ('agent' in items[0].to ? 'Sent' : 'Dropped') : null
const ITEM = { id: 41 }
const memberOf = (key: string) =>
	(Object.keys(MEMBERS) as Array<Member>).find((m) => MEMBERS[m] === key)!

const ADMIN = 'admin:u'
const AT = '2026-12-01T10:00:00.000Z'
const ROOT = 'root'
const CONVERSATION = threadPlace(ROOT)

const RUN = { idle: 'Idle', queued: 'Queued', running: 'Running' } as const

const EMPTY: ThreadBriefType = {
	context: null,
	goal: null,
	finishedWhen: [],
	adminTodos: [],
	learnings: [],
	outcome: null,
}

const message = (
	id: string,
	author: string,
	extra: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: AT,
	author,
	authorName: author,
	body: id,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: id === ROOT ? 'ready' : CONVERSATION,
	corrected: null,
	receipt: false,
	parent: id === ROOT ? null : ROOT,
	github: null,
	wokenBy: null,
	pick: null,
	...extra,
})

const goalEdit = (has: boolean): BriefEditType => ({
	goal: has ? 'Ship the streak screen' : '',
})

// A shared room's thread with two agents in it, driven through `step` and
// through what the room keeps beside it: each agent's status, built by
// settledStatus as the room builds it, and the thread's replies. Each line
// logs what waitingOn reads, as the spec's state, for `spock trace` (the
// module_trace model) to check.
class Traced {
	life: ThreadLife = {
		closedAt: null,
		closedBy: null,
		title: null,
		brief: EMPTY,
		wrapUp: null,
		lists: emptyLists,
	}
	leftover: ReadonlyArray<{ to: Leftover }> = []
	item: PullRequestItemType | null = null
	root: CrewMessageType | null = null
	replies: Array<CrewMessageType> = []
	private running = new Set<Member>()
	private queued = new Set<Member>()
	private lines: Array<string> = []

	constructor() {
		this.log('State::init')
	}

	get statuses(): Record<string, AgentStatusType> {
		return Object.fromEntries(
			(Object.keys(MEMBERS) as Array<Member>).map((m) => [
				MEMBERS[m],
				settledStatus(
					undefined,
					this.running.has(m) ? AT : null,
					AT,
					this.running.has(m) ? [CONVERSATION] : [],
					this.queued.has(m) ? [CONVERSATION] : []
				)!,
			])
		)
	}

	get waiting(): WaitingOnType {
		return waitingOn(
			{
				root: this.root!,
				closedAt: this.life.closedAt,
				pullRequest: this.item ? [this.item] : [],
			},
			this.replies,
			this.statuses
		)
	}

	open(byAgent: boolean, woken: Array<Member> = []) {
		this.root = message(ROOT, byAgent ? MEMBERS.a : ADMIN)
		this.wake(woken)
		return this.log('State::open', [byAgent])
	}

	adminPosts(woken: Array<Member> = []) {
		const posted = this.step({
			type: 'post',
			author: ADMIN,
			members: Object.values(MEMBERS),
		})
		expect(posted.wakesMembers).toBe(true)
		this.replies.push(message(`m${this.replies.length}`, ADMIN))
		this.answer(posted.answers)
		this.wake(woken)
		return this.log('State::admin_posts')
	}

	runStarts(m: Member) {
		this.queued.delete(m)
		this.running.add(m)
		return this.log('State::run_starts', [m])
	}

	wakeFails(m: Member) {
		this.queued.delete(m)
		return this.log('State::wake_fails', [m])
	}

	agentPosts(m: Member) {
		const posted = this.step({
			type: 'post',
			author: MEMBERS[m],
			members: Object.values(MEMBERS),
		})
		expect(posted.wakesMembers).toBe(false)
		this.replies.push(message(`m${this.replies.length}`, MEMBERS[m]))
		return this.log('State::agent_posts', [m])
	}

	agentBringsCard(m: Member) {
		this.step({
			type: 'bringCard',
			by: MEMBERS[m],
			members: Object.values(MEMBERS),
		})
		this.replies.push(
			message(`card-${m}`, MEMBERS[m], {
				card: {
					kind: 'decide',
					title: 'Which one?',
					actions: [{ id: 'x', label: 'This one' }],
					ref: null,
				},
			})
		)
		return this.log('State::agent_brings_card', [m])
	}

	runEnds(m: Member) {
		this.running.delete(m)
		return this.log('State::run_ends', [m])
	}

	// The answer goes to the conversation that brought the card, which it
	// wakes while the thread is open, unless it is a dismissal.
	adminAnswersCard(m: Member, dismissed = false) {
		const card = this.replies.find((reply) => reply.id === `card-${m}`)!
		card.answer = { actionId: 'x', label: 'This one', by: ADMIN, at: AT }
		if (!this.life.closedAt && !dismissed) this.wake([m])
		return this.log('State::admin_answers_card', [m, dismissed])
	}

	get stage() {
		return threadStage(this.life, this.replies)
	}

	adminEditsGoal(has: boolean) {
		return this.adminEditsBrief(goalEdit(has))
	}

	adminEditsBrief(edit: BriefEditType) {
		const before = this.waiting
		this.editBrief(ADMIN, edit)
		expect(this.waiting).toEqual(before)
		return this.log('State::admin_edits_brief', [!!this.life.brief.goal])
	}

	agentEditsGoal(m: Member, has: boolean) {
		return this.agentEditsBrief(m, goalEdit(has))
	}

	// Its receipt is a reply, which is not a word.
	agentEditsBrief(m: Member, edit: BriefEditType) {
		const before = this.waiting
		const { changes, answers } = this.editBrief(MEMBERS[m], edit)
		this.answer(answers)
		this.replies.push(
			message(`m${this.replies.length}`, MEMBERS[m], {
				receipt: true,
				body: changes.join('\n'),
			})
		)
		expect(this.waiting).toEqual(before)
		return this.log('State::agent_edits_brief', [m, !!this.life.brief.goal])
	}

	adminCloses() {
		const closed = this.step({ type: 'close', by: ADMIN, at: AT })
		this.answer(closed.answers)
		this.closes(closed.settled)
		return this.log('State::admin_closes')
	}

	prCloses(woken: Array<Member> = []) {
		this.root ??= message(ROOT, 'github')
		this.item = {
			...ITEM,
			text: 'Tick the dashboard',
			heading: null,
			source: 'https://github.com/example/tide/pull/7',
			to: null,
			listed: null,
			proposal: null,
		}
		this.life = {
			...this.life,
			lists: { ...this.life.lists, pullRequest: [ITEM] },
		}
		this.wake(woken)
		return this.log('State::pr_closes')
	}

	agentProposesOutcome(m: Member) {
		this.step({
			type: 'proposeOutcomes',
			by: MEMBERS[m],
			members: Object.values(MEMBERS),
			ids: [ITEM.id],
		})
		return this.log('State::agent_proposes_outcome', [m])
	}

	adminSettles(to: ItemOutcomeType) {
		this.settles(
			this.step({ type: 'settle', items: [{ id: ITEM.id, to }] }).settled
		)
		return this.log('State::admin_settles')
	}

	private closes(settled: Array<SettledItem>) {
		this.leftover = settled.flatMap((item) =>
			item.list === 'leftovers' ? [item] : []
		)
		this.settles(settled)
	}

	private settles(settled: Array<SettledItem>) {
		for (const item of settled) {
			if (item.list === 'pullRequest') {
				this.item = { ...this.item!, to: item.to }
			}
		}
	}

	private get itemState() {
		if (!this.item) return 'Unfound'
		if (!this.item.to) return 'Undecided'
		return this.item.to.as === 'parked' ? 'Parked' : 'Done'
	}

	agentProposesWrap(m: Member, leftover?: Leftover) {
		const id = `wrap-${this.replies.length}`
		const proposed = this.step({
			type: 'proposeWrapUp',
			id,
			by: MEMBERS[m],
			members: Object.values(MEMBERS),
			leftovers: leftover ? [{ text: 'Announce it', to: leftover }] : [],
		})
		this.replies.push(
			message(id, MEMBERS[m], {
				body: 'The streak screen shipped.',
				card: {
					kind: 'wrap-up',
					title: 'Ready to wrap',
					actions: [
						{ id: 'close', label: wrapUpAnswers.close },
						{ id: 'keep-working', label: wrapUpAnswers['keep-working'] },
					],
					ref: null,
				},
			})
		)
		this.answer(proposed.answers)
		return this.log('State::agent_proposes_wrap', [m])
	}

	// Its answer wakes the member that proposed it.
	adminKeepsWorking() {
		const { by } = this.life.wrapUp!
		const kept = this.step({ type: 'keepWorking', id: this.life.wrapUp!.id })
		this.answer(kept.answers)
		this.wake([memberOf(by)])
		return this.log('State::admin_keeps_working')
	}

	adminWrapsUp(leftovers: Array<Leftover> = [], to?: ItemOutcomeType) {
		const wrapUp = this.life.wrapUp!
		const card = this.replies.find((reply) => reply.id === wrapUp.id)!
		const closed = this.step({
			type: 'close',
			by: ADMIN,
			at: AT,
			wrapUp: {
				id: wrapUp.id,
				outcome: card.body,
				learnings: [],
				lists: {
					leftovers: leftovers.map((place) => ({
						text: 'Announce it',
						to: place,
					})),
					pullRequest: to ? [{ ...ITEM, to }] : [],
				},
				members: Object.values(MEMBERS),
			},
		})
		this.answer(closed.answers)
		this.closes(closed.settled)
		return this.log('State::admin_wraps_up')
	}

	adminReopens() {
		this.step({ type: 'reopen' })
		return this.log('State::admin_reopens')
	}

	wrapUpStates() {
		return this.replies
			.filter((reply) => reply.card?.kind === 'wrap-up')
			.map((reply) => wrapUpState(reply.answer))
	}

	trace() {
		return this.lines.join('\n') + '\n'
	}

	private answer(answers: Extract<Stepped, { ok: true }>['answers']) {
		if (!answers) return
		const card = this.replies.find((reply) => reply.id === answers.id)!
		card.answer = {
			actionId: answers.as,
			label: wrapUpAnswers[answers.as],
			by: ADMIN,
			at: AT,
		}
	}

	private step(event: ThreadEvent) {
		const result = step(this.life, event)
		if (!result.ok) throw new Error(result.error)
		this.life = result.thread
		return result
	}

	private editBrief(by: string, change: BriefEditType) {
		return this.step({
			type: 'editBrief',
			by,
			members: Object.values(MEMBERS),
			projects: [],
			edit: change,
		})
	}

	// A woken member that is running reads the message in that run.
	private wake(woken: Array<Member>) {
		for (const m of woken) if (!this.running.has(m)) this.queued.add(m)
	}

	private log(name: string, args: Array<string | boolean> = []) {
		const started = this.root !== null
		const statuses = this.statuses
		if (started && !this.life.closedAt && this.waiting.state !== 'working') {
			// The spec's not_on_you_while_working, on what the app shows.
			expect(this.running.size + this.queued.size).toBe(0)
		}
		this.lines.push(
			JSON.stringify({
				action: name,
				...(args.length ? { args } : {}),
				state: {
					started,
					closed: !!this.life.closedAt,
					goal: !!this.life.brief.goal,
					runs: (Object.keys(MEMBERS) as Array<Member>).map((m) => [
						m,
						RUN[runIn(statuses[MEMBERS[m]], CONVERSATION)],
					]),
					last: !started
						? 'NoWord'
						: lastWord(this.root!, this.replies) === 'agent'
							? 'AgentWord'
							: 'AdminWord',
					cards: this.replies
						.filter(
							(reply) => waitsOnAdmin(reply) && reply.card?.kind !== 'wrap-up'
						)
						.map((reply) => memberOf(reply.author)),
					wrap: this.life.wrapUp ? memberOf(this.life.wrapUp.by) : null,
					wrapped: this.life.brief.outcome !== null,
					leftover: outcomeIn(this.life.lists.leftovers),
					settled: outcomeIn(this.leftover),
					item: this.itemState,
				},
			})
		)
		return this
	}
}

const traced = (name: string, run: Traced) =>
	expect(run.trace()).toMatchFileSnapshot(
		`../../spec/threads/traces/${name}.jsonl`
	)

const state = (run: Traced) => run.waiting.state

describe('what a thread waits on', () => {
	it('open: waits on the agents it woke, or has no answer when it woke nobody', async () => {
		const woke = new Traced().open(false, ['a'])
		expect(woke.waiting).toEqual({ state: 'working', working: ['product-1'] })
		await traced('open', woke)

		const nobody = new Traced().open(false)
		expect(state(nobody)).toBe('no-answer')
		await traced('open-wakes-nobody', nobody)
	})

	it('open by an agent: waits on the admin', async () => {
		const run = new Traced().open(true)
		expect(state(run)).toBe('you')
		await traced('open-by-agent', run)
	})

	it('run_starts and wake_fails: working until a woken run fails to start', async () => {
		const run = new Traced().open(false, ['a', 'b'])
		expect(run.waiting.working).toEqual(['product-1', 'product-2'])
		run.runStarts('a').wakeFails('b')
		expect(run.waiting).toEqual({ state: 'working', working: ['product-1'] })
		run.runEnds('a')
		expect(state(run)).toBe('no-answer')
		await traced('wake-fails', run)
	})

	it('agent_posts and run_ends: an answer in words waits on the admin', async () => {
		const run = new Traced().open(false, ['a']).runStarts('a').agentPosts('a')
		expect(state(run)).toBe('working')
		run.runEnds('a')
		expect(state(run)).toBe('you')
		await traced('agent-answers', run)
	})

	it('admin_posts past a waiting card: working while the run goes, then on the admin (#99)', async () => {
		const run = new Traced()
			.open(false, ['a'])
			.runStarts('a')
			.agentBringsCard('a')
		expect(state(run)).toBe('working')
		run.runEnds('a')
		expect(state(run)).toBe('you')
		run.adminPosts(['a'])
		expect(state(run)).toBe('working')
		run.runStarts('a').runEnds('a')
		expect(state(run)).toBe('you')
		await traced('card-waits-while-working', run)
	})

	it('admin_answers_card: wakes the member that brought it, and a dismissal wakes nobody', async () => {
		const run = new Traced()
			.open(false, ['a', 'b'])
			.runStarts('a')
			.runStarts('b')
			.agentBringsCard('a')
			.agentBringsCard('b')
			.runEnds('a')
			.runEnds('b')
			.adminAnswersCard('a')
		expect(run.waiting).toEqual({ state: 'working', working: ['product-1'] })
		run.runStarts('a').runEnds('a').adminAnswersCard('b', true)
		expect(state(run)).toBe('no-answer')
		await traced('answer-card', run)
	})

	it('admin_closes: waits on nobody, unless a card still waits', async () => {
		const run = new Traced()
			.open(false, ['a'])
			.runStarts('a')
			.agentBringsCard('a')
			.adminCloses()
		expect(state(run)).toBe('you')
		run.runEnds('a').adminAnswersCard('a')
		expect(run.waiting).toEqual({ state: 'none', working: [] })
		await traced('close', run)
	})

	it('admin_edits_brief and agent_edits_brief: the stage moves, and whose move it is does not', async () => {
		const run = new Traced().open(false, ['a']).runStarts('a')
		expect(run.stage).toBe('opened')
		run.agentEditsGoal('a', true)
		expect(run.stage).toBe('under-way')
		expect(run.replies.at(-1)?.body).toBe(
			'set the goal: Ship the streak screen'
		)
		run.runEnds('a')
		expect(state(run)).toBe('no-answer')
		run.adminEditsGoal(false)
		expect(run.stage).toBe('opened')
		run.adminCloses()
		expect(run.stage).toBe('closed')
		await traced('goal', run)
	})

	it('agent_proposes_wrap, admin_keeps_working, admin_wraps_up and admin_reopens', async () => {
		const run = new Traced()
			.open(false, ['a'])
			.runStarts('a')
			.agentProposesWrap('a')
		expect(run.stage).toBe('ready-to-wrap')
		expect(state(run)).toBe('working')
		run.runEnds('a')
		expect(state(run)).toBe('you')
		run.adminKeepsWorking()
		expect(run.stage).toBe('opened')
		expect(run.waiting).toEqual({ state: 'working', working: ['product-1'] })
		run
			.runStarts('a')
			.agentProposesWrap('a')
			.agentProposesWrap('a', DROPPED)
			.runEnds('a')
		expect(run.wrapUpStates()).toEqual(['kept-working', 'withdrawn', 'waiting'])
		run.adminWrapsUp([SENT])
		expect(run.stage).toBe('closed')
		expect(run.life.brief.outcome).toBe('The streak screen shipped.')
		expect(run.wrapUpStates()).toEqual(['kept-working', 'withdrawn', 'closed'])
		expect(run.waiting).toEqual({ state: 'none', working: [] })
		run.adminReopens()
		expect(run.stage).toBe('opened')
		expect(state(run)).toBe('no-answer')
		await traced('wrap-up', run)
	})

	it('admin_posts withdraws a waiting wrap-up, and admin_closes answers one with nothing kept', async () => {
		const withdrawn = new Traced()
			.open(false, ['b'])
			.runStarts('b')
			.agentProposesWrap('b', SENT)
			.runEnds('b')
			.adminPosts(['b'])
		expect(withdrawn.wrapUpStates()).toEqual(['withdrawn'])
		expect(withdrawn.stage).toBe('opened')
		await traced('wrap-up-withdrawn', withdrawn)

		const closed = new Traced()
			.open(false, ['b'])
			.runStarts('b')
			.agentProposesWrap('b', SENT)
			.runEnds('b')
			.adminCloses()
		expect(closed.wrapUpStates()).toEqual(['closed'])
		expect(closed.life.brief.outcome).toBeNull()
		expect(state(closed)).toBe('none')
		await traced('wrap-up-closed', closed)
	})

	it('agent_edits_brief withdraws a waiting wrap-up, whoever proposed it, and admin_edits_brief leaves it', async () => {
		const run = new Traced()
			.open(false, ['a', 'b'])
			.runStarts('a')
			.runStarts('b')
			.agentProposesWrap('a', SENT)
			.agentEditsBrief('a', {
				learnings: [
					{ text: 'Ask for two layouts', target: { agent: 'product-2' } },
				],
			})
		expect(run.wrapUpStates()).toEqual(['withdrawn'])
		expect(run.stage).toBe('opened')
		expect(run.replies.at(-1)?.body).toContain(
			'withdrew the wrap-up that waited'
		)
		run.agentProposesWrap('a').runEnds('a').agentEditsGoal('b', true)
		expect(run.wrapUpStates()).toEqual(['withdrawn', 'withdrawn'])
		run.agentProposesWrap('b').runEnds('b')
		expect(state(run)).toBe('you')
		run.adminEditsBrief({ learnings: [] })
		expect(run.wrapUpStates()).toEqual(['withdrawn', 'withdrawn', 'waiting'])
		expect(run.stage).toBe('ready-to-wrap')
		expect(state(run)).toBe('you')
		await traced('wrap-up-brief-edited', run)
	})

	it("pr_closes, agent_proposes_outcome and admin_settles: the pull request's item waits on the admin until they settle it", async () => {
		const run = new Traced().prCloses(['a'])
		expect(run.waiting.state).toBe('working')
		run.runStarts('a').agentProposesOutcome('a').runEnds('a')
		expect(state(run)).toBe('you')
		run.adminSettles({ as: 'filed', ref: 'tide#9' })
		expect(state(run)).toBe('no-answer')
		run.adminSettles({ as: 'parked' })
		await traced('pull-request-items', run)
	})

	it('pr_closes with nobody woken, and closing: an item nobody settled is parked, or goes where the card says', async () => {
		const elsewhere = new Traced().prCloses()
		expect(state(elsewhere)).toBe('you')
		elsewhere.adminCloses()
		expect(elsewhere.item?.to).toEqual({ as: 'parked' })
		await traced('pull-request-closed', elsewhere)

		const card = new Traced()
			.prCloses(['a'])
			.runStarts('a')
			.agentProposesWrap('a')
			.runEnds('a')
			.prCloses()
			.adminWrapsUp([], { as: 'not-an-issue' })
		expect(card.item?.to).toEqual({ as: 'not-an-issue' })
		await traced('pull-request-wrapped-up', card)
	})

	it('admin_posts after a quiet answer: no answer once the woken run ends without a word', async () => {
		const run = new Traced()
			.open(false, ['a'])
			.runStarts('a')
			.agentPosts('a')
			.runEnds('a')
			.adminPosts(['a'])
			.runStarts('a')
			.runEnds('a')
		expect(state(run)).toBe('no-answer')
		await traced('no-answer', run)
	})
})

const life: ThreadLife = {
	closedAt: null,
	closedBy: null,
	title: null,
	brief: EMPTY,
	wrapUp: null,
	lists: emptyLists,
}
const closed = { ...life, closedAt: AT, closedBy: ADMIN }
const post = (thread: ThreadLife, author: string, members = ['product-2']) =>
	step(thread, { type: 'post', author, members })
const bring = (thread: ThreadLife, by: string) =>
	step(thread, { type: 'bringCard', by, members: ['product-2'] })

describe('step', () => {
	it("lets the admin and the members talk, and wakes members for the admin's posts", () => {
		expect(post(life, ADMIN)).toEqual({
			ok: true,
			thread: life,
			wakesMembers: true,
			changes: [],
			answers: null,
			settled: [],
		})
		expect(post(life, 'product-1', ['product-2', 'product-1'])).toMatchObject({
			ok: true,
			wakesMembers: false,
		})
		expect(post(life, 'product-1')).toEqual({
			ok: false,
			status: 409,
			error: 'You are not in that thread.',
		})
	})

	it('takes no post once the admin closed it', () => {
		expect(post(closed, ADMIN)).toMatchObject({ ok: false, status: 409 })
		expect(post(closed, 'product-2')).toMatchObject({ ok: false })
	})

	it("takes a member's card while it is open, and none once it is closed", () => {
		expect(bring(waiting, 'product-2')).toEqual({
			ok: true,
			thread: waiting,
			wakesMembers: false,
			changes: [],
			answers: null,
			settled: [],
		})
		expect(bring(life, 'product-1')).toMatchObject({
			ok: false,
			error: 'You are not in that thread.',
		})
		expect(bring(closed, 'product-2')).toEqual({
			ok: false,
			status: 409,
			error: 'The admin closed this thread.',
		})
	})

	it('closes once, keeping when and by whom', () => {
		const once = step(life, { type: 'close', by: ADMIN, at: AT })
		expect(once).toMatchObject({ ok: true, thread: closed })
		const again = step(closed, {
			type: 'close',
			by: 'admin:v',
			at: '2026-12-02T10:00:00.000Z',
		})
		expect(again).toMatchObject({ ok: false, status: 409 })
	})

	it('renames an open thread, and a blank title gives it back its first message', () => {
		const named = step(life, { type: 'rename', title: '  Streak \n screen ' })
		expect(named).toMatchObject({
			ok: true,
			thread: { title: 'Streak screen' },
		})
		expect(
			step({ ...life, title: 'Streak' }, { type: 'rename', title: ' ' })
		).toMatchObject({ ok: true, thread: { title: null } })
		expect(step(closed, { type: 'rename', title: 'Late' })).toMatchObject({
			ok: false,
			status: 409,
		})
	})
})

const wrapUp = (
	thread: ThreadLife,
	id: string,
	by = 'product-2',
	leftovers: Array<Leftover> = []
) =>
	step(thread, {
		type: 'proposeWrapUp',
		id,
		by,
		members: ['product-2'],
		leftovers: leftovers.map((to) => ({ text: 'Announce it', to })),
	})
const waiting = { ...life, wrapUp: { id: 'w1', by: 'product-2' as const } }

describe('a wrap-up', () => {
	it("is a member's, in an open thread, and replaces the one that waited", () => {
		expect(wrapUp(life, 'w1')).toMatchObject({
			ok: true,
			thread: { wrapUp: { id: 'w1', by: 'product-2' } },
			answers: null,
		})
		expect(wrapUp(waiting, 'w2')).toMatchObject({
			ok: true,
			thread: { wrapUp: { id: 'w2' } },
			answers: { id: 'w1', by: 'product-2', as: 'replaced' },
		})
		expect(wrapUp(life, 'w1', 'product-1')).toMatchObject({ ok: false })
		expect(
			wrapUp(life, 'w1', 'product-2', [{ agent: 'product-1', as: 'todo' }])
		).toEqual({
			ok: false,
			status: 409,
			error:
				'Miles is not in this thread: send that leftover to a member, or drop it.',
		})
		expect(wrapUp(life, 'w1', 'product-2', [{ dropped: true }])).toMatchObject({
			ok: true,
		})
		expect(wrapUp(life, 'w1', ADMIN)).toMatchObject({ ok: false })
		expect(wrapUp(closed, 'w1')).toMatchObject({
			ok: false,
			error: 'The admin closed this thread.',
		})
	})

	it("is withdrawn by the admin's post, and not by a member's", () => {
		expect(post(waiting, ADMIN)).toMatchObject({
			thread: { wrapUp: null },
			answers: { id: 'w1', as: 'withdrawn' },
		})
		expect(post(waiting, 'product-2')).toMatchObject({
			thread: { wrapUp: { id: 'w1' } },
			answers: null,
		})
	})

	it("is withdrawn by an agent's edit that changes the brief, and not by the admin's", () => {
		expect(edit(waiting, 'product-2', { goal: 'Ship it' })).toMatchObject({
			thread: { wrapUp: null, brief: { goal: 'Ship it' } },
			wakesMembers: false,
			changes: ['set the goal: Ship it', 'withdrew the wrap-up that waited'],
			answers: { id: 'w1', as: 'brief-changed' },
		})
		expect(edit(waiting, 'product-2', { goal: '' })).toMatchObject({
			thread: { wrapUp: { id: 'w1' } },
			changes: [],
			answers: null,
		})
		expect(edit(waiting, ADMIN, { goal: 'Ship it' })).toMatchObject({
			thread: { wrapUp: { id: 'w1' }, brief: { goal: 'Ship it' } },
			changes: ['set the goal: Ship it'],
			answers: null,
		})
	})

	it('keeps working only while it waits', () => {
		expect(step(waiting, { type: 'keepWorking', id: 'w1' })).toMatchObject({
			ok: true,
			thread: { wrapUp: null },
			wakesMembers: false,
			answers: { id: 'w1', as: 'keep-working' },
		})
		expect(step(waiting, { type: 'keepWorking', id: 'w0' })).toEqual({
			ok: false,
			status: 409,
			error: 'That wrap-up no longer waits.',
		})
	})

	it('closes from the card with its outcome and the ticks, and from anywhere else with neither', () => {
		const leftovers: ThreadLists['leftovers'] = [
			{ text: 'Announce it', to: { agent: 'product-2', as: 'todo' } },
			{ text: 'Old palette', to: DROPPED },
		]
		const ticked: ThreadLife = {
			...waiting,
			lists: { leftovers, pullRequest: [ITEM] },
			brief: {
				...EMPTY,
				outcome: 'An older outcome',
				learnings: [
					{ ...learning(true), by: 'product-2', keep: true },
					{
						text: 'Not on the card',
						by: 'product-2',
						target: { agent: 'product-2' },
						keep: true,
					},
				],
			},
		}
		const fromCard = step(ticked, {
			type: 'close',
			by: ADMIN,
			at: AT,
			wrapUp: {
				id: 'w1',
				outcome: 'Shipped \n it',
				learnings: [{ text: 'Ask for two layouts', keep: false }],
				lists: {
					leftovers: [
						{ text: 'Announce it', to: DROPPED },
						{
							text: 'Old palette',
							to: { agent: 'product-2', as: 'open-item' },
						},
					],
					pullRequest: [{ ...ITEM, to: { as: 'not-an-issue' } }],
				},
				members: ['product-2'],
			},
		})
		expect(fromCard).toMatchObject({
			ok: true,
			thread: {
				closedAt: AT,
				wrapUp: null,
				lists: emptyLists,
				brief: {
					outcome: 'Shipped it',
					learnings: [{ keep: false }, { keep: true }],
				},
			},
			answers: { id: 'w1', as: 'close' },
			settled: [
				{ list: 'leftovers', text: 'Announce it', to: DROPPED },
				{
					list: 'leftovers',
					text: 'Old palette',
					to: { agent: 'product-2', as: 'open-item' },
				},
				{ ...ITEM, list: 'pullRequest', to: { as: 'not-an-issue' } },
			],
		})
		expect(step(ticked, { type: 'close', by: ADMIN, at: AT })).toMatchObject({
			ok: true,
			thread: { brief: { outcome: null } },
			answers: { id: 'w1', as: 'closed' },
			settled: [
				...leftovers.map(({ text }) => ({
					list: 'leftovers',
					text,
					to: DROPPED,
				})),
				{ ...ITEM, list: 'pullRequest', to: { as: 'parked' } },
			],
		})
		expect(
			step(life, {
				type: 'close',
				by: ADMIN,
				at: AT,
				wrapUp: {
					id: 'w1',
					outcome: 'x',
					learnings: [],
					lists: { leftovers: [], pullRequest: [] },
					members: ['product-2'],
				},
			})
		).toMatchObject({ ok: false, error: 'That wrap-up no longer waits.' })
	})

	it('reopens a closed thread, keeping its outcome, and wakes nobody', () => {
		const wrapped = { ...closed, brief: { ...EMPTY, outcome: 'Shipped' } }
		expect(step(wrapped, { type: 'reopen' })).toEqual({
			ok: true,
			thread: { ...wrapped, closedAt: null, closedBy: null },
			wakesMembers: false,
			changes: [],
			answers: null,
			settled: [],
		})
		expect(step(life, { type: 'reopen' })).toEqual({
			ok: false,
			status: 409,
			error: 'This thread is open.',
		})
	})
})

const propose = (thread: ThreadLife, by: string, ids: Array<number>) =>
	step(thread, {
		type: 'proposeOutcomes',
		by,
		members: ['product-1'],
		ids,
	})

describe("a pull request's items", () => {
	const holding = {
		...life,
		lists: { ...emptyLists, pullRequest: [ITEM] },
	}
	it("takes a member's proposals only for items that wait there", () => {
		expect(propose(holding, 'product-1', [41])).toMatchObject({
			ok: true,
			thread: holding,
			settled: [],
		})
		expect(propose(holding, 'product-2', [41])).toMatchObject({ ok: false })
		expect(propose(holding, 'product-1', [41, 42])).toMatchObject({
			error:
				'Nothing was proposed: p#42 does not wait in this thread. The admin may have settled it already.',
		})
		expect(
			propose({ ...holding, closedAt: AT }, 'product-1', [41])
		).toMatchObject({ error: 'The admin closed this thread.' })
	})

	it('settles one, again if the admin changes their mind, while the thread is open', () => {
		const item = { ...ITEM, to: { as: 'not-an-issue' as const } }
		const settled = [{ ...item, list: 'pullRequest' }]
		expect(step(holding, { type: 'settle', items: [item] })).toMatchObject({
			thread: life,
			settled,
		})
		expect(step(life, { type: 'settle', items: [item] })).toMatchObject({
			settled,
		})
		expect(step(closed, { type: 'settle', items: [item] })).toMatchObject({
			ok: false,
		})
	})
})

describe('list types', () => {
	it('tells an agent each outcome and what it means', () => {
		expect(listPrompt('leftovers')).toBe(
			`the leftovers, what is still to do once the thread closes, each with where it goes: "todo", on a member's to-do list; "open-item", among a member's items open with the admin; or "dropped", kept nowhere`
		)
	})
})

const edit = (
	thread: ThreadLife,
	by: string,
	change: Extract<ThreadEvent, { type: 'editBrief' }>['edit']
) =>
	step(thread, {
		type: 'editBrief',
		by,
		members: ['product-2'],
		projects: ['sunlo'],
		edit: change,
	})

const learning = (keep?: boolean) => ({
	text: 'Ask for two layouts',
	target: { agent: 'product-2' as const },
	keep,
})

describe('editBrief', () => {
	it('takes edits from the admin and the members of an open thread only', () => {
		expect(edit(life, 'product-1', { goal: 'x' })).toEqual({
			ok: false,
			status: 409,
			error: 'You are not in that thread.',
		})
		expect(edit(closed, ADMIN, { goal: 'x' })).toMatchObject({
			ok: false,
			error: 'The admin closed this thread.',
		})
		expect(edit(life, ADMIN, { goal: ' Ship \n it ' })).toMatchObject({
			ok: true,
			wakesMembers: false,
			thread: { brief: { goal: 'Ship it' } },
			changes: ['set the goal: Ship it'],
		})
	})

	it('lets an agent name the thread only while it has no title', () => {
		const named = edit(life, 'product-2', { title: 'Streak' })
		expect(named).toMatchObject({
			ok: true,
			thread: { title: 'Streak' },
			changes: ['named the thread "Streak"'],
		})
		const titled = { ...life, title: 'Streak' }
		expect(edit(titled, 'product-2', { title: 'Other' })).toEqual({
			ok: false,
			status: 409,
			error:
				'The thread is already called "Streak"; only the admin renames it.',
		})
		expect(
			edit(titled, 'product-2', { title: 'Streak', goal: 'x' })
		).toMatchObject({ ok: true, changes: ['set the goal: x'] })
		expect(edit(titled, ADMIN, { title: 'Other' })).toMatchObject({
			ok: true,
			thread: { title: 'Other' },
		})
	})

	it('says what changed in each list, a line each', () => {
		const before: ThreadLife = {
			...life,
			brief: {
				...EMPTY,
				context: 'Old',
				goal: 'Ship it',
				finishedWhen: [
					{ text: 'Designs approved', done: false },
					{ text: 'Shipped', done: false },
				],
			},
		}
		const stepped = edit(before, 'product-2', {
			context: '',
			finishedWhen: [
				{ text: 'Designs approved', done: true },
				{ text: 'Announced', done: false },
			],
			adminTodos: [{ text: 'Pick a palette', done: false }],
		})
		expect(stepped).toMatchObject({
			ok: true,
			changes: [
				'cleared the context',
				'ticked "Designs approved" in Finished when',
				'added "Announced" to Finished when',
				'removed "Shipped" from Finished when',
				`added "Pick a palette" to the admin's to-dos`,
			],
		})
		expect(edit(before, 'product-2', { goal: 'Ship it' })).toMatchObject({
			ok: true,
			changes: [],
		})
	})

	it('keeps who wrote a learning, and leaves keeping it to the admin', () => {
		const added = edit(life, 'product-2', { learnings: [learning(false)] })
		expect(added).toMatchObject({
			ok: true,
			thread: {
				brief: {
					learnings: [{ ...learning(true), by: 'product-2' }],
				},
			},
			changes: [`added a learning for Keiko's memory: "Ask for two layouts"`],
		})
		const after = added.ok ? added.thread : life
		const setAside = edit(after, ADMIN, {
			learnings: [{ ...learning(false), target: { project: 'sunlo' } }],
		})
		expect(setAside).toMatchObject({
			ok: true,
			thread: { brief: { learnings: [{ by: 'product-2', keep: false }] } },
			changes: [
				'sent "Ask for two layouts" to the rules of sunlo',
				'set aside the learning "Ask for two layouts"',
			],
		})
		expect(edit(after, ADMIN, { learnings: [] })).toMatchObject({
			changes: ['removed the learning "Ask for two layouts"'],
		})
		expect(
			edit(after, ADMIN, {
				learnings: [{ ...learning(), target: { project: 'gone' } }],
			})
		).toEqual({ ok: false, status: 409, error: 'No project "gone"' })
	})
})

describe('lastWord', () => {
	const root = message(ROOT, ADMIN)
	it('skips receipts and cards', () => {
		expect(lastWord(root, [])).toBe('admin')
		expect(
			lastWord(root, [
				message('r', 'product-1', { receipt: true }),
				message('c', 'product-1', {
					card: { kind: 'know', title: null, actions: [], ref: null },
				}),
			])
		).toBe('admin')
		expect(lastWord(root, [message('m', 'product-1')])).toBe('agent')
	})
})

describe('runIn', () => {
	it('reads a run in the conversation, going or queued', () => {
		const status = (running: Array<string>, queued: Array<string>) =>
			settledStatus(undefined, running.length ? AT : null, AT, running, queued)!
		expect(runIn(status([CONVERSATION], []), CONVERSATION)).toBe('running')
		expect(runIn(status(['memory'], [CONVERSATION]), CONVERSATION)).toBe(
			'queued'
		)
		expect(runIn(status(['memory'], []), CONVERSATION)).toBe('idle')
		expect(runIn(undefined, CONVERSATION)).toBe('idle')
	})
})

const stage = (closedAt: string | null, goal: string | null, wrap = false) =>
	stageOf({ closedAt, goal, wrapUpWaits: wrap })

describe('stageOf', () => {
	it('reads closed, then a waiting wrap-up, then the goal', () => {
		expect(stage(null, null)).toBe('opened')
		expect(stage(null, 'Ship the streak screen')).toBe('under-way')
		expect(stage(null, null, true)).toBe('ready-to-wrap')
		expect(stage(AT, 'Ship the streak screen', true)).toBe('closed')
	})
})
