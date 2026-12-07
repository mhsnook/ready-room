import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DAY } from './open-threads'

// A record this browser keeps for itself in localStorage. Each window holds
// its own copy and saves all of it, so a window reloads the record when
// another one saves, or it would save over the other's entries.
export function browserRecord<T>(name: string) {
	const store = create<Record<string, T>>()(persist(() => ({}), { name }))
	if (typeof window !== 'undefined') {
		window.addEventListener('storage', (event) => {
			if (event.key === name) void store.persist.rehydrate()
		})
	}
	return store
}

// What a browser keeps for itself goes after this.
export const keptSince = () => new Date(Date.now() - 30 * DAY).toISOString()
