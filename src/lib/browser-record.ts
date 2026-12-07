import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const KEPT_MS = 30 * 86_400_000

// A record this browser keeps for itself in localStorage, read with the
// hook `use`. Each window holds its own copy and saves all of it, so a
// window reloads the record when another one saves, or it would save over
// the other's entries.
export function browserRecord<T>(name: string, dateOf: (value: T) => string) {
	const use = create<Record<string, T>>()(persist(() => ({}), { name }))
	if (typeof window !== 'undefined') {
		window.addEventListener('storage', (event) => {
			if (event.key === name) void use.persist.rehydrate()
		})
	}
	// Sets an entry, or removes it with undefined. Entries dated more than a
	// month back go too, so the record does not grow for good.
	const set = (key: string, value: T | undefined) => {
		const since = new Date(Date.now() - KEPT_MS).toISOString()
		use.setState((record) => {
			const kept = Object.fromEntries(
				Object.entries(record).filter(
					([other, entry]) => other !== key && dateOf(entry) > since
				)
			)
			return value === undefined ? kept : { ...kept, [key]: value }
		}, true)
	}
	return { use, set }
}
