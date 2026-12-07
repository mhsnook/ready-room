import type { KeyboardEvent } from 'react'

// Whether the admin's last move was a key pressed outside a text box. A
// choice made that way leaves focus where it was, so the admin can keep
// moving through a list.
let byKeyboard = false

const isEditable = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(target.isContentEditable ||
		['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

if (typeof window !== 'undefined') {
	window.addEventListener(
		'keydown',
		(event) => (byKeyboard = !isEditable(event.target)),
		true
	)
	window.addEventListener('pointerdown', () => (byKeyboard = false), true)
}

export const choosingByKeyboard = () => byKeyboard

// For each item of a list marked `data-arrow-list`: arrow keys, Home and
// End move focus among the list's items, those marked `data-arrow-item`,
// and Space opens the focused one as Enter does. Give one item tabIndex 0
// and the rest -1, so Tab leaves the list instead of walking it.
export function arrowKeys(orientation: 'vertical' | 'horizontal') {
	const [back, forward] =
		orientation === 'vertical'
			? ['ArrowUp', 'ArrowDown']
			: ['ArrowLeft', 'ArrowRight']
	return (event: KeyboardEvent<HTMLElement>) => {
		const list = event.currentTarget.closest('[data-arrow-list]')
		if (!list) return
		const items = [...list.querySelectorAll<HTMLElement>('[data-arrow-item]')]
		const index = items.indexOf(event.currentTarget)
		const next = {
			[back]: items[index - 1],
			[forward]: items[index + 1],
			Home: items[0],
			End: items.at(-1),
		}[event.key]
		if (event.key === ' ') {
			event.preventDefault()
			items[index].click()
		} else if (next) {
			event.preventDefault()
			next.focus()
		}
	}
}
