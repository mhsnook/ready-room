import {
	isSharedPlace,
	isThreadPlace,
	placeOf,
	roomOf,
	threadPlace,
	type AgentStatusType,
	type CrewKey,
	type MessagePlaceType,
	type SharedPlaceType,
} from '../../shared/crew'

// A run is keyed by the Flue conversation it runs in, so one agent can run
// in several conversations at once: `memory`, for its own room and the work
// at its desk; `shared:<place>`, one for each shared room; the conversation
// of each side-thread it helps in, `thread:<first message id>`; one for each
// thread in its own room, `dm:<first message id>`; and one for each triage
// of a project's feedback, `triage:<project>:<time>`.
export type RunKey = string

export const MAIN_RUN: RunKey = 'memory'
export const threadRun = (root: string): RunKey => `thread:${root}`
// The side-thread a run is in, or null for a run outside side-threads.
export const threadOfRun = (run: RunKey) =>
	run.startsWith('thread:') ? run.slice('thread:'.length) : null

// `thread:` is taken by side-threads, whose runs differ: a helper answers a
// favour there, while a thread in an agent's own room is the admin's.
export const dmRun = (root: string): RunKey => `dm:${root}`
// The thread in the agent's own room a run is in, or null.
export const dmOfRun = (run: RunKey) =>
	run.startsWith('dm:') ? run.slice('dm:'.length) : null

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
// thread's cards, sketches, drafts and receipt stay in the thread. A
// side-thread's run is a favour in the asker's room: its replies go through
// reply_in_thread and its receipt to the thread (finishThreadRun), and what
// it brings the admin lands in the helper's own room. A run with no place
// of its own, such as a triage, falls back to the agent's own room.
export type RunPlace = { place: MessagePlaceType; parent: string | null }

export function placeForRun(agent: CrewKey, run: RunKey): RunPlace {
	const dm = dmOfRun(run)
	if (dm) return { place: threadPlace(dm), parent: dm }
	const shared = placeOfRun(run)
	if (shared) return { place: shared, parent: null }
	return { place: placeOf(roomOf(agent)), parent: null }
}

// What a conversation is created with, so the agent knows where it is.
export type ConversationData = {
	thread?: string
	// A thread in the agent's own room, by its first message.
	dm?: string
	place?: SharedPlaceType
	triage?: true
	project?: string
}

export function conversationData(run: RunKey): ConversationData | undefined {
	const thread = threadOfRun(run)
	if (thread) return { thread }
	const dm = dmOfRun(run)
	if (dm) return { dm }
	const place = placeOfRun(run)
	return place ? { place } : undefined
}

// The run a conversation's creation data names.
export function runOfConversation(data: ConversationData | undefined): RunKey {
	if (data?.thread) return threadRun(data.thread)
	if (data?.dm) return dmRun(data.dm)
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

// A message the agent wrote, and for a side-thread reply, who asked in that
// thread.
export type PostRow = { place: MessagePlaceType; threadAsker: string | null }

// Whether the agent's main run posted any of these messages. A reply in a
// side-thread the agent was asked in came from that thread's own run; a
// reply in a side-thread it asked in came from its main run, which is where
// the helper's replies reach it.
export function mainRunPosted(agent: CrewKey, posts: Array<PostRow>) {
	return posts.some(
		(post) => !isThreadPlace(post.place) || post.threadAsker === agent
	)
}

// The conversation a woken agent hears a message in: a thread's own in the
// agent's room, a side-thread's own for its helper, the conversation that
// asked for its asker, and otherwise the conversation of the place the
// message was written in.
export function wakeRun(wake: {
	place: MessagePlaceType
	thread?: { root: string; to: 'helper' | 'asker'; run?: RunKey }
	dm?: string
}): RunKey {
	if (wake.dm) return dmRun(wake.dm)
	if (wake.thread?.to === 'helper') return threadRun(wake.thread.root)
	if (wake.thread) return wake.thread.run ?? MAIN_RUN
	return runOfPlace(wake.place)
}
