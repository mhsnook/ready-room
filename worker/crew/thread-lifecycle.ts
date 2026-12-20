import {
	isAdminAuthor,
	isCrewKey,
	learningTargetName,
	type BriefEditType,
	type ChecklistItemType,
	type LearningType,
	type ThreadBriefType,
} from '../../shared/crew'

// The admin's thread with the crew (docs/threads.md). `step` follows
// spec/threads/lifecycle.spock; the room's thread methods save what it
// returns, and nothing else writes a thread's title, brief or close.

export type ThreadLife = {
	closedAt: string | null
	closedBy: string | null
	title: string | null
	brief: ThreadBriefType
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
	| { type: 'close'; by: string; at: string }

export type Stepped =
	| {
			ok: true
			thread: ThreadLife
			wakesMembers: boolean
			// What a brief edit changed, a line each, for its receipt.
			changes: Array<string>
	  }
	| { ok: false; status: 409; error: string }

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

const CLOSED = 'The admin closed this thread.'
const NOT_IN = 'You are not in that thread.'

const moved = (thread: ThreadLife, wakesMembers = false) => ({
	ok: true as const,
	thread,
	wakesMembers,
	changes: [],
})

// The admin and the members talk, and the admin's posts go to the members
// (postInThread says which). Only the admin renames or closes it, which the
// API sees to.
export function step(thread: ThreadLife, event: ThreadEvent): Stepped {
	switch (event.type) {
		case 'post': {
			const member = event.members.includes(event.author)
			if (!member && !isAdminAuthor(event.author)) return refuse(NOT_IN)
			if (thread.closedAt) return refuse(CLOSED)
			return moved(thread, !member)
		}
		case 'rename': {
			if (thread.closedAt) return refuse(CLOSED)
			return moved({ ...thread, title: oneLine(event.title) || null })
		}
		case 'editBrief':
			return editBrief(thread, event)
		case 'close':
			if (thread.closedAt) return refuse(CLOSED)
			return moved({ ...thread, closedAt: event.at, closedBy: event.by })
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
	return { ...moved({ ...thread, title, brief }), changes }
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
