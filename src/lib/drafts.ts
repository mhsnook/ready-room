import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// What the admin has typed and not sent, by where it would go: a room's
// place, a thread's place, or a new thread's tab. Kept in this browser only.
const useDrafts = create<Record<string, string>>()(
	persist(() => ({}), { name: 'ready-room-drafts' })
)

export const newThreadDraft = (room: string) => `new-thread:${room}`

export function useDraft(key: string) {
	const draft = useDrafts((drafts) => drafts[key] ?? '')
	const setDraft = (update: string | ((draft: string) => string)) =>
		useDrafts.setState(
			(drafts) => {
				const { [key]: current = '', ...rest } = drafts
				const next = typeof update === 'string' ? update : update(current)
				return next ? { ...rest, [key]: next } : rest
			},
			// Replaced whole, so an emptied draft leaves no key behind.
			true
		)
	return [draft, setDraft] as const
}
