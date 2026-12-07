import { browserRecord } from './browser-record'

// What the admin has typed and not sent, by where it would go: a room's
// place, a thread's place, or a new thread's tab. Kept in this browser only.
const drafts = browserRecord<{ text: string; at: string }>(
	'ready-room-drafts',
	(draft) => draft.at
)

export const newThreadDraft = (room: string) => `new-thread:${room}`

export function useDraft(key: string) {
	const draft = drafts.use((record) => record[key]?.text ?? '')
	const setDraft = (update: string | ((draft: string) => string)) => {
		const text =
			typeof update === 'string'
				? update
				: update(drafts.use.getState()[key]?.text ?? '')
		drafts.set(key, text ? { text, at: new Date().toISOString() } : undefined)
	}
	return [draft, setDraft] as const
}
