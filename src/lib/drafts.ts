import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { keptSince } from './room-tabs'

type Draft = { text: string; at: string }

// What the admin has typed and not sent, by where it would go: a room's
// place, a thread's place, or a new thread's tab. Kept in this browser only.
const useDrafts = create<Record<string, Draft>>()(
	persist(() => ({}), { name: 'ready-room-drafts' })
)

export const newThreadDraft = (room: string) => `new-thread:${room}`

export function useDraft(key: string) {
	const draft = useDrafts((drafts) => drafts[key]?.text ?? '')
	const setDraft = (update: string | ((draft: string) => string)) =>
		useDrafts.setState(
			(drafts) => {
				const since = keptSince()
				const kept = Object.fromEntries(
					Object.entries(drafts).filter(
						([other, { at }]) => other !== key && at > since
					)
				)
				const text =
					typeof update === 'string' ? update : update(drafts[key]?.text ?? '')
				return text
					? { ...kept, [key]: { text, at: new Date().toISOString() } }
					: kept
			},
			// Replaced whole, so an emptied or stale draft leaves no key behind.
			true
		)
	return [draft, setDraft] as const
}
