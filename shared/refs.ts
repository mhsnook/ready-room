import { isSharedPlace, type SharedPlaceType } from './crew'

// What a link in an agent's text points at inside the app: a room's document,
// a thread, a message, a shared room, an item a pull request left, or an issue
// or pull request on GitHub. remarkCrew turns a bare "#854", "sunlo#854" or
// "owner/name#854" into a `github:` link, and "p#41" into an `item:` link, so
// every kind reaches CrewText as a link.
export type RefTarget =
	| { kind: 'doc'; id: number }
	// `on` is what came before the "#": a project's key or owner/name.
	| { kind: 'github'; number: number; on?: string }
	// A thread, in any room (threadHref).
	| { kind: 'thread'; root: string }
	// One message, in any room or thread.
	| { kind: 'message'; id: string }
	// A shared room, as in `room:project:sunlo` or `room:ready`.
	| { kind: 'room'; place: SharedPlaceType }
	// An item a closed pull request left (shared/pull-request-items.ts).
	| { kind: 'item'; id: number }

// "p#41" in prose, as the crew writes an item (itemRef), after the character
// before it. No project can take the key "p".
export const ITEM_REFS = /(^|[^\w&#/.-])(p#\d+)(?![\w-])/gi
export const itemHref = (id: number) => `item:${id}`

// "p#41" in prose, as the crew writes an item (itemRef), after the character
// before it. No project can take the key "p".
export const ITEM_REFS = /(^|[^\w&#/.-])(p#\d+)(?![\w-])/gi

export const githubHref = (number: number, on?: string) =>
	`github:${on ? `${on}#` : ''}${number}`

export function parseRef(href: string): RefTarget | null {
	const doc = /^doc:(\d+)$/i.exec(href)
	if (doc) return { kind: 'doc', id: Number(doc[1]) }
	// Text written before threads lived outside agents' rooms has the room
	// first, as `thread:product-2/<id>`.
	const thread = /^thread:(?:[\w-]+\/)?([\w-]+)$/.exec(href)
	if (thread) return { kind: 'thread', root: thread[1] }
	const message = /^msg:([\w-]+)$/.exec(href)
	if (message) return { kind: 'message', id: message[1] }
	const room = /^room:(.+)$/.exec(href)
	if (room) {
		return isSharedPlace(room[1]) ? { kind: 'room', place: room[1] } : null
	}
	const item = /^item:(\d+)$/.exec(href)
	if (item) return { kind: 'item', id: Number(item[1]) }
	const github = /^github:(?:([\w.-]+(?:\/[\w.-]+)?)#)?(\d+)$/i.exec(href)
	if (!github) return null
	const number = Number(github[2])
	return github[1]
		? { kind: 'github', number, on: github[1] }
		: { kind: 'github', number }
}

// Every link target in markdown text, in order.
export const linkHrefs = (text: string) =>
	[...text.matchAll(/\]\(\s*<?([^)\s>]+)/g)].map(([, href]) => href)
