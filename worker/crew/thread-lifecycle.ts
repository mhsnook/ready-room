import {
	displayName,
	isAdminAuthor,
	isCrewKey,
	learningTargetName,
	type BriefEditType,
	type ChecklistItemType,
	type CrewKey,
	type LearningType,
	type ThreadBriefType,
	type WrapUpAnswerType,
} from '../../shared/crew'
import { itemRef, type SettleInputType } from '../../shared/pull-request-items'
import {
	listKeys,
	listTypes,
	type ListKey,
	type SettledItem,
	type SettledLists,
	type ThreadLists,
} from '../../shared/thread-lists'

// The admin's thread with the crew (docs/threads.md). `step` follows
// spec/threads/lifecycle.spock; the room's thread methods save what it
// returns, and nothing else writes a thread's title, brief or close, or
// answers a wrap-up card.

export type ThreadLife = {
	closedAt: string | null
	closedBy: string | null
	title: string | null
	brief: ThreadBriefType
	// The wrap-up card that waits, read from the thread's replies rather
	// than stored on the row.
	wrapUp: { id: string; by: CrewKey } | null
	// The items nobody has settled. The leftovers are the waiting wrap-up
	// card's, and go with it.
	lists: ThreadLists
}

export type ThreadEvent =
	// `members`: the agents in the thread now.
	| { type: 'post'; author: string; members: ReadonlyArray<string> }
	// An empty title clears it, and the first message names the thread again.
	| { type: 'rename'; title: string }
	// The admin from the gear, or a member's run with edit_thread_brief. An
	// agent names the thread only while it has no title. `projects`: the
	// keys a learning can target.
	| {
			type: 'editBrief'
			by: string
			members: ReadonlyArray<string>
			projects: ReadonlyArray<string>
			edit: BriefEditType
	  }
	// A member's run bringing any card but a wrap-up.
	| { type: 'bringCard'; by: string; members: ReadonlyArray<string> }
	// A member's run with propose_wrap_up. `id` is the card's message.
	| {
			type: 'proposeWrapUp'
			id: string
			by: string
			members: ReadonlyArray<string>
			leftovers: ThreadLists['leftovers']
	  }
	// A member's run with propose_outcomes, for these of its pull request's
	// items. The room keeps the proposals, which settle nothing.
	| {
			type: 'proposeOutcomes'
			by: string
			members: ReadonlyArray<string>
			ids: ReadonlyArray<number>
	  }
	// The admin settles some of them, from the sidebar or by filing a draft
	// that covers them. One settled already can be settled another way.
	| { type: 'settle'; items: ReadonlyArray<SettleInputType> }
	| { type: 'keepWorking'; id: string }
	// `wrapUp` when the admin closes from the wrap-up card: its outcome,
	// the learnings they left ticked or not, and its lists' items with the
	// outcomes they chose.
	| {
			type: 'close'
			by: string
			at: string
			wrapUp?: {
				id: string
				outcome: string
				learnings: ReadonlyArray<{ text: string; keep: boolean }>
				lists: SettledLists
				members: ReadonlyArray<string>
			}
	  }
	| { type: 'reopen' }

// The wrap-up card a step answers, and how.
export type WrapUpAnswer = { id: string; by: CrewKey; as: WrapUpAnswerType }

export type Stepped =
	| {
			ok: true
			thread: ThreadLife
			wakesMembers: boolean
			// What a brief edit changed, a line each, for its receipt.
			changes: Array<string>
			answers: WrapUpAnswer | null
			// The items this settled, for the room to send.
			settled: Array<SettledItem>
	  }
	| { ok: false; status: 409; error: string }

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

const CLOSED = 'The admin closed this thread.'
const NOT_IN = 'You are not in that thread.'
const GONE = 'That wrap-up no longer waits.'

// A closed thread's.
const noLists: ThreadLists = { leftovers: [], pullRequest: [] }

const moved = (thread: ThreadLife, wakesMembers = false) => ({
	ok: true as const,
	thread,
	wakesMembers,
	changes: [],
	answers: null,
	settled: [],
})

// The waiting wrap-up, if any, answered `as`, and `thread` without it.
const withoutWrapUp = (
	before: ThreadLife,
	as: WrapUpAnswerType,
	thread: ThreadLife = before,
	wakesMembers = false
) => ({
	...moved(
		{ ...thread, wrapUp: null, lists: { ...thread.lists, leftovers: [] } },
		wakesMembers
	),
	answers: before.wrapUp ? { ...before.wrapUp, as } : null,
})

const strayLeftover = (
	leftovers: ThreadLists['leftovers'],
	members: ReadonlyArray<string>
) => {
	const stray = leftovers.find(
		({ to }) => 'agent' in to && !members.includes(to.agent)
	)?.to
	return stray && 'agent' in stray
		? refuse(
				`${displayName(stray.agent)} is not in this thread: send that leftover to a member, or drop it.`
			)
		: null
}

// Each item of a list with the outcome the admin chose, or without any
// chosen, the one its type gives an item nobody settled.
const settleList = <K extends ListKey>(
	list: K,
	waiting: ThreadLists,
	chosen: SettledLists | undefined
) =>
	(
		chosen?.[list] ??
		waiting[list].map((item) => ({ ...item, to: listTypes[list].unsettled }))
	).map((item) => ({ ...item, list }) as SettledItem)

// The admin and the members talk, and the admin's posts go to the members
// (postInThread says which). A wrap-up describes the thread as it stood, so
// the admin's post and an agent's edit to the brief each withdraw a waiting
// one. Only the admin renames, closes, reopens or answers a wrap-up, which
// the API sees to.
export function step(thread: ThreadLife, event: ThreadEvent): Stepped {
	switch (event.type) {
		case 'post': {
			const member = event.members.includes(event.author)
			if (!member && !isAdminAuthor(event.author)) return refuse(NOT_IN)
			if (thread.closedAt) return refuse(CLOSED)
			if (member) return moved(thread)
			return withoutWrapUp(thread, 'withdrawn', thread, true)
		}
		case 'rename': {
			if (thread.closedAt) return refuse(CLOSED)
			return moved({ ...thread, title: oneLine(event.title) || null })
		}
		case 'editBrief':
			return editBrief(thread, event)
		case 'bringCard':
			if (!event.members.includes(event.by)) return refuse(NOT_IN)
			if (thread.closedAt) return refuse(CLOSED)
			return moved(thread)
		case 'proposeWrapUp': {
			if (!isCrewKey(event.by) || !event.members.includes(event.by)) {
				return refuse(NOT_IN)
			}
			if (thread.closedAt) return refuse(CLOSED)
			const stray = strayLeftover(event.leftovers, event.members)
			if (stray) return stray
			const proposed = withoutWrapUp(thread, 'replaced')
			return {
				...proposed,
				thread: {
					...thread,
					wrapUp: { id: event.id, by: event.by },
					lists: { ...thread.lists, leftovers: event.leftovers },
				},
			}
		}
		case 'proposeOutcomes': {
			if (!event.members.includes(event.by)) return refuse(NOT_IN)
			if (thread.closedAt) return refuse(CLOSED)
			const waiting = new Set(thread.lists.pullRequest.map(({ id }) => id))
			const others = event.ids.filter((id) => !waiting.has(id))
			return others.length
				? refuse(
						`Nothing was proposed: ${others.map(itemRef).join(', ')} ${others.length === 1 ? 'does' : 'do'} not wait in this thread. The admin may have settled ${others.length === 1 ? 'it' : 'them'} already.`
					)
				: moved(thread)
		}
		case 'settle': {
			if (thread.closedAt) return refuse(CLOSED)
			const settled = new Set(event.items.map(({ id }) => id))
			const pullRequest = thread.lists.pullRequest.filter(
				({ id }) => !settled.has(id)
			)
			return {
				...moved({ ...thread, lists: { ...thread.lists, pullRequest } }),
				settled: event.items.map((item) => ({ ...item, list: 'pullRequest' })),
			}
		}
		case 'keepWorking':
			if (thread.wrapUp?.id !== event.id) return refuse(GONE)
			return withoutWrapUp(thread, 'keep-working')
		case 'close': {
			if (thread.closedAt) return refuse(CLOSED)
			const { wrapUp } = event
			if (wrapUp && thread.wrapUp?.id !== wrapUp.id) return refuse(GONE)
			const stray =
				wrapUp && strayLeftover(wrapUp.lists.leftovers, wrapUp.members)
			if (stray) return stray
			const kept = new Map(
				wrapUp?.learnings.map((learning) => [learning.text, learning.keep])
			)
			const closed = withoutWrapUp(thread, wrapUp ? 'close' : 'closed', {
				...thread,
				closedAt: event.at,
				closedBy: event.by,
				brief: {
					...thread.brief,
					outcome: wrapUp ? oneLine(wrapUp.outcome) : null,
					learnings: thread.brief.learnings.map((learning) => ({
						...learning,
						keep: kept.get(learning.text) ?? learning.keep,
					})),
				},
			})
			return {
				...closed,
				thread: { ...closed.thread, lists: noLists },
				settled: listKeys.flatMap((list) =>
					settleList(list, thread.lists, wrapUp?.lists)
				),
			}
		}
		case 'reopen':
			if (!thread.closedAt) return refuse('This thread is open.')
			return moved({ ...thread, closedAt: null, closedBy: null })
	}
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

function editBrief(
	thread: ThreadLife,
	event: Extract<ThreadEvent, { type: 'editBrief' }>
): Stepped {
	const { edit, by } = event
	if (!event.members.includes(by) && !isAdminAuthor(by)) return refuse(NOT_IN)
	if (thread.closedAt) return refuse(CLOSED)
	const title =
		edit.title === undefined ? thread.title : oneLine(edit.title) || null
	if (isCrewKey(by) && title !== thread.title && thread.title !== null) {
		return refuse(
			`The thread is already called "${thread.title}"; only the admin renames it.`
		)
	}
	const unknown = edit.learnings
		?.map(({ target }) => ('project' in target ? target.project : null))
		.find((project) => project !== null && !event.projects.includes(project))
	if (unknown) return refuse(`No project "${unknown}"`)
	const before = thread.brief
	const brief: ThreadBriefType = {
		...before,
		context: edit.context === undefined ? before.context : edit.context || null,
		goal: edit.goal === undefined ? before.goal : oneLine(edit.goal) || null,
		finishedWhen: edit.finishedWhen ?? before.finishedWhen,
		adminTodos: edit.adminTodos ?? before.adminTodos,
		learnings: edit.learnings
			? edit.learnings.map((learning) => {
					const kept = before.learnings.find(
						(old) => old.text === learning.text
					)
					return {
						text: learning.text,
						by: kept?.by ?? by,
						target: learning.target,
						// Ticking it is the admin's sign-off.
						keep: isAdminAuthor(by)
							? (learning.keep ?? kept?.keep ?? true)
							: (kept?.keep ?? true),
					}
				})
			: before.learnings,
	}
	const changes = [
		...(title !== thread.title
			? [title ? `named the thread "${title}"` : 'cleared the title']
			: []),
		...textChange('the context', before.context, brief.context, false),
		...textChange('the goal', before.goal, brief.goal, true),
		...listChanges('Finished when', before.finishedWhen, brief.finishedWhen),
		...listChanges("the admin's to-dos", before.adminTodos, brief.adminTodos),
		...learningChanges(before.learnings, brief.learnings),
	]
	const edited = { ...thread, title, brief }
	// The admin's edit leaves a waiting wrap-up: it wakes nobody, so nobody
	// would propose again (brief_leaves_the_turn in the spec).
	if (isAdminAuthor(by) || !changes.length || !thread.wrapUp) {
		return { ...moved(edited), changes }
	}
	return {
		...withoutWrapUp(thread, 'brief-changed', edited),
		changes: [...changes, 'withdrew the wrap-up that waited'],
	}
}

function textChange(
	what: string,
	before: string | null,
	after: string | null,
	quote: boolean
) {
	if (before === after) return []
	if (!after) return [`cleared ${what}`]
	const verb = before ? 'changed' : 'set'
	return [quote ? `${verb} ${what}: ${after}` : `${verb} ${what}`]
}

// Each list's items are matched by their text: an edited text is one item
// removed and another added.
function diffByText<T extends { text: string }>(
	before: ReadonlyArray<T>,
	after: ReadonlyArray<T>,
	say: {
		added: (item: T) => string
		changed: (was: T, item: T) => Array<string>
		removed: (item: T) => string
	}
) {
	const old = new Map(before.map((item) => [item.text, item]))
	const now = new Set(after.map((item) => item.text))
	return [
		...after.flatMap((item) => {
			const was = old.get(item.text)
			return was ? say.changed(was, item) : [say.added(item)]
		}),
		...before.filter((item) => !now.has(item.text)).map(say.removed),
	]
}

const listChanges = (
	list: string,
	before: ReadonlyArray<ChecklistItemType>,
	after: ReadonlyArray<ChecklistItemType>
) =>
	diffByText(before, after, {
		added: (item) => `added "${item.text}" to ${list}`,
		changed: (was, item) =>
			was.done === item.done
				? []
				: [`${item.done ? 'ticked' : 'unticked'} "${item.text}" in ${list}`],
		removed: (item) => `removed "${item.text}" from ${list}`,
	})

const learningChanges = (
	before: ReadonlyArray<LearningType>,
	after: ReadonlyArray<LearningType>
) =>
	diffByText(before, after, {
		added: (learning) =>
			`added a learning for ${learningTargetName(learning.target)}: "${learning.text}"`,
		changed: (was, learning) => [
			...(learningTargetName(was.target) !== learningTargetName(learning.target)
				? [`sent "${learning.text}" to ${learningTargetName(learning.target)}`]
				: []),
			...(was.keep !== learning.keep
				? [
						`${learning.keep ? 'kept' : 'set aside'} the learning "${learning.text}"`,
					]
				: []),
		],
		removed: (learning) => `removed the learning "${learning.text}"`,
	})
