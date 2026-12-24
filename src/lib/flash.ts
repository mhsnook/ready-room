import { useEffect, useRef } from 'react'

// Scrolls to an element and flashes it.
export function flash(element: Element) {
	element.scrollIntoView({ behavior: 'smooth', block: 'center' })
	element.animate(
		[{ backgroundColor: 'var(--color-primary-100)' }, { backgroundColor: '' }],
		{ duration: 1600 }
	)
}

// For a list whose entries carry their id as `data-key`: flashes the one a
// link led to.
export function useFlashItem(id: number | undefined) {
	const list = useRef<HTMLUListElement>(null)
	useEffect(() => {
		const entry = id && list.current?.querySelector(`li[data-key="${id}"]`)
		if (entry) flash(entry)
	}, [id])
	return list
}
