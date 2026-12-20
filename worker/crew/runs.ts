import {
	isSharedPlace,
	placeOf,
	roomOf,
	threadPlace,
	threadRootOf,
	type AgentStatusType,
	type CrewKey,
	type MessagePlaceType,
	type SharedPlaceType,
} from '../../shared/crew'
import type { Sql } from './paintings'

// A run is keyed by the Flue conversation it runs in, so one agent can run
// in several conversations at once: `memory`, for its own room and the work
// at its desk; `shared:<place>`, one for each shared room; one for each
// thread it is in, `thread:<first message id>`; one for each favour it was
// asked, `favour:<note id>`; and one for each triage of a project's
// feedback, `triage:<project>:<time>`.
export type RunKey = string

export const MAIN_RUN: RunKey = 'memory'
export const threadRun = (root: string): RunKey => `thread:${root}`
// The thread a run is in, or null for a run outside threads.
export const threadOfRun = (run: RunKey) => threadRootOf(run)

// A favour's replies are in the place under its note, `thread:<root>`, like a
// thread's, but its helper's conversation is its own kind.
export const favourRun = (root: string): RunKey => `favour:${root}`
export const favourOfRun = (run: RunKey) =>
	run.startsWith('favour:') ? run.slice('favour:'.length) : null
// The message a run hangs under: a thread's first, or a favour's note.
export const rootOfRun = (run: RunKey) => threadOfRun(run) ?? favourOfRun(run)

export const sharedRun = (place: SharedPlaceType): RunKey => `shared:${place}`
// The shared room a run is in, or null for a run outside shared rooms.
export function placeOfRun(run: RunKey): SharedPlaceType | null {
	const place = run.startsWith('shared:') ? run.slice('shared:'.length) : null
	return place !== null && isSharedPlace(place) ? place : null
}

// The conversation that hears about something in `place`: a shared room's
// own, or the agent's main one for its own room.
export const runOfPlace = (place: MessagePlaceType): RunKey =>
	isSharedPlace(place) ? sharedRun(place) : MAIN_RUN

// Where a run's posts land: the place of the conversation it runs in, so a
// thread's replies, cards, sketches, drafts and receipt stay in the thread.
// A run with no place of its own, such as a triage, falls back to the
// agent's own room.
export type RunPlace = { place: MessagePlaceType; parent: string | null }

export function placeForRun(agent: CrewKey, run: RunKey): RunPlace {
	const root = rootOfRun(run)
	if (root) return { place: threadPlace(root), parent: root }
	const shared = placeOfRun(run)
	if (shared) return { place: shared, parent: null }
	return { place: placeOf(roomOf(agent)), parent: null }
}

// An agent's @mention in a shared room's thread, which brings the agent
// it names into the thread.
export const MENTION_SIGNAL = 'thread.mention'
// The signal that sets a run's effort apart from its conversation's: the
// weekly brief, which runs in the Ready Room's.
export const WEEKLY_BRIEF_SIGNAL = 'weekly.brief'

export type RunEffort = 'low' | 'medium'

// How hard a run thinks: medium in a thread the admin is in with one agent,
// the weekly meeting included, and for the weekly brief; low in the agent's
// own room, the shared rooms and their threads, a favour and a triage.
export function effortForRun(
	run: RunKey,
	woke: { kind: 'user' } | { kind: 'signal'; type: string },
	conversation?: ConversationData
): RunEffort {
	const signal = woke.kind === 'signal' ? woke.type : null
	if (threadOfRun(run)) {
		return conversation?.shared || conversation?.favour ? 'low' : 'medium'
	}
	return signal === WEEKLY_BRIEF_SIGNAL ? 'medium' : 'low'
}

// What a conversation is created with, so the agent knows where it is.
export type ConversationData = {
	thread?: string
	// What a thread's conversation was created with before every thread's key
	// was `thread:<root>`. Flue keeps it, so a turn it resumes reads it.
	dm?: string
	// The favour's note. `true`, beside `thread`, is a favour's conversation
	// from before favours had conversations of their own kind.
	favour?: string | true
	// A shared room's thread, where several agents talk.
	shared?: true
	place?: SharedPlaceType
	triage?: true
	project?: string
}

export function conversationData(
	run: RunKey,
	made: { shared?: boolean } = {}
): ConversationData | undefined {
	const favour = favourOfRun(run)
	if (favour) return { favour }
	const thread = threadOfRun(run)
	if (thread) {
		return { thread, ...(made.shared ? { shared: true as const } : {}) }
	}
	const place = placeOfRun(run)
	return place ? { place } : undefined
}

// The run a conversation's creation data names.
export function runOfConversation(data: ConversationData | undefined): RunKey {
	if (typeof data?.favour === 'string') return favourRun(data.favour)
	if (data?.thread) return threadRun(data.thread)
	if (data?.dm) return threadRun(data.dm)
	if (data?.place) return sharedRun(data.place)
	return MAIN_RUN
}

// How long an input no run has read counts as queued. A lost delivery
// would otherwise show the agent working until that conversation's next run.
export const INPUT_QUEUED_MS = 10 * 60_000

// The agent's conversations with an input that counts as queued at `at`.
export const queuedConversations = (
	sql: Sql,
	agent: CrewKey,
	at = Date.now()
): Array<RunKey> =>
	sql<{ conversation: RunKey }>`
		select distinct conversation from conversation_input
		where agent = ${agent}
			and at >= ${new Date(at - INPUT_QUEUED_MS).toISOString()}
		order by conversation`.map((row) => row.conversation)

// The status an agent should show, given when the first of its running runs
// started (null when none is running) and the conversations with input no
// run has read, or null when its status already shows that.
export function settledStatus(
	status: AgentStatusType | undefined,
	since: string | null,
	at: string,
	running: Array<RunKey> = [],
	queued: Array<RunKey> = []
): AgentStatusType | null {
	const sameQueue = (status?.queued ?? []).join() === queued.join()
	const waiting = queued.length ? { queued } : {}
	if (since) {
		const same =
			status?.state === 'working' &&
			status.since === since &&
			(status.in ?? []).join() === running.join() &&
			sameQueue
		return same
			? null
			: {
					state: 'working',
					since,
					...(running.length ? { in: running } : {}),
					...waiting,
				}
	}
	if (status?.state === 'idle') {
		return sameQueue ? null : { state: 'idle', since: status.since, ...waiting }
	}
	return { state: 'idle', since: at, ...waiting }
}

// The conversation a woken agent hears a message in: a thread's own for
// its members, the favour's for its helper, the one that passed the note for
// a favour's asker, and otherwise the conversation of the place the message
// was written in.
export function wakeRun(wake: {
	place: MessagePlaceType
	thread?: { root: string }
	favour?: { root: string; to: 'helper' | 'asker'; run: RunKey }
}): RunKey {
	if (wake.favour) {
		return wake.favour.to === 'helper'
			? favourRun(wake.favour.root)
			: wake.favour.run
	}
	if (wake.thread) return threadRun(wake.thread.root)
	return runOfPlace(wake.place)
}
