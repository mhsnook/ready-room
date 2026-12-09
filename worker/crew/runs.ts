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

// A run is keyed by the Flue conversation it runs in, so one agent can run
// in several conversations at once: `memory`, for its own room and the work
// at its desk; `shared:<place>`, one for each shared room; one for each
// thread it owns, `thread:<first message id>`, a favour it was asked
// included; and one for each triage of a project's feedback,
// `triage:<project>:<time>`.
export type RunKey = string

export const MAIN_RUN: RunKey = 'memory'
export const threadRun = (root: string): RunKey => `thread:${root}`
// The thread a run is in, or null for a run outside threads.
export const threadOfRun = (run: RunKey) => threadRootOf(run)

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
	const thread = threadOfRun(run)
	if (thread) return { place: threadPlace(thread), parent: thread }
	const shared = placeOfRun(run)
	if (shared) return { place: shared, parent: null }
	return { place: placeOf(roomOf(agent)), parent: null }
}

// The signals that set a run's effort apart from its conversation's: the
// note or reply that wakes a favour's owner, which also creates the favour's
// conversation, and the weekly brief, which runs in the Ready Room's.
export const FAVOUR_SIGNAL = 'thread.message'
// An agent's @mention in a shared room's thread, which brings the agent
// it names into the thread.
export const MENTION_SIGNAL = 'thread.mention'
export const WEEKLY_BRIEF_SIGNAL = 'weekly.brief'

export type RunEffort = 'low' | 'medium'

// How hard a run thinks: medium in a thread the admin is in with one agent,
// the weekly meeting included, and for the weekly brief; low in the agent's
// own room, the shared rooms and their threads, a favour and a triage. A favour's conversation from
// before `favour` was recorded is known only by the signal of its run.
export function effortForRun(
	run: RunKey,
	woke: { kind: 'user' } | { kind: 'signal'; type: string },
	conversation?: ConversationData
): RunEffort {
	const signal = woke.kind === 'signal' ? woke.type : null
	if (threadOfRun(run)) {
		return conversation?.favour ||
			conversation?.shared ||
			signal === FAVOUR_SIGNAL
			? 'low'
			: 'medium'
	}
	return signal === WEEKLY_BRIEF_SIGNAL ? 'medium' : 'low'
}

// What a conversation is created with, so the agent knows where it is.
export type ConversationData = {
	thread?: string
	// What a thread's conversation was created with before every thread's key
	// was `thread:<root>`. Flue keeps it, so a turn it resumes reads it.
	dm?: string
	favour?: true
	// A shared room's thread, where several agents talk.
	shared?: true
	place?: SharedPlaceType
	triage?: true
	project?: string
}

export function conversationData(
	run: RunKey,
	made: { favour?: boolean; shared?: boolean } = {}
): ConversationData | undefined {
	const thread = threadOfRun(run)
	if (thread) {
		return {
			thread,
			...(made.favour ? { favour: true as const } : {}),
			...(made.shared ? { shared: true as const } : {}),
		}
	}
	const place = placeOfRun(run)
	return place ? { place } : undefined
}

// The run a conversation's creation data names.
export function runOfConversation(data: ConversationData | undefined): RunKey {
	if (data?.thread) return threadRun(data.thread)
	if (data?.dm) return threadRun(data.dm)
	if (data?.place) return sharedRun(data.place)
	return MAIN_RUN
}

// The status an agent should show, given when the first of its running runs
// started (null when none is running), or null when its status already
// shows that.
export function settledStatus(
	status: AgentStatusType | undefined,
	since: string | null,
	at: string,
	running: Array<RunKey> = []
): AgentStatusType | null {
	if (since) {
		const same =
			status?.state === 'working' &&
			status.since === since &&
			(status.in ?? []).join() === running.join()
		return same
			? null
			: { state: 'working', since, ...(running.length ? { in: running } : {}) }
	}
	return status?.state === 'idle' ? null : { state: 'idle', since: at }
}

// The conversation a woken agent hears a message in: a thread's own for
// the agent that owns it, the conversation that asked for a favour's asker,
// and otherwise the conversation of the place the message was written in.
export function wakeRun(wake: {
	place: MessagePlaceType
	thread?: { root: string; to: 'owner' | 'asker'; run?: RunKey }
}): RunKey {
	if (wake.thread?.to === 'owner') return threadRun(wake.thread.root)
	if (wake.thread) return wake.thread.run ?? MAIN_RUN
	return runOfPlace(wake.place)
}
