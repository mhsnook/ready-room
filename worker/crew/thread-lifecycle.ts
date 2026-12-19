import { isAdminAuthor } from '../../shared/crew'

// The admin's thread with the crew (docs/threads.md). `step` follows
// spec/threads/lifecycle.spock; the room's thread methods save what it
// returns, and nothing else writes a thread's title or its close.

export type ThreadLife = {
	closedAt: string | null
	closedBy: string | null
	title: string | null
}

export type ThreadEvent =
	// `members`: the agents in the thread now.
	| { type: 'post'; author: string; members: ReadonlyArray<string> }
	// An empty title clears it, and the first message names the thread again.
	| { type: 'rename'; title: string }
	| { type: 'close'; by: string; at: string }

export type Stepped =
	| { ok: true; thread: ThreadLife; wakesMembers: boolean }
	| { ok: false; status: 409; error: string }

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

const CLOSED = 'The admin closed this thread.'

// The admin and the members talk, and the admin's posts go to the members
// (postInThread says which). Only the admin renames or closes it, which the
// API sees to.
export function step(thread: ThreadLife, event: ThreadEvent): Stepped {
	switch (event.type) {
		case 'post': {
			const member = event.members.includes(event.author)
			if (!member && !isAdminAuthor(event.author)) {
				return refuse('You are not in that thread.')
			}
			if (thread.closedAt) return refuse(CLOSED)
			return { ok: true, thread, wakesMembers: !member }
		}
		case 'rename': {
			if (thread.closedAt) return refuse(CLOSED)
			const title = event.title.replace(/\s+/g, ' ').trim() || null
			return { ok: true, thread: { ...thread, title }, wakesMembers: false }
		}
		case 'close':
			if (thread.closedAt) return refuse(CLOSED)
			return {
				ok: true,
				wakesMembers: false,
				thread: { ...thread, closedAt: event.at, closedBy: event.by },
			}
	}
}
