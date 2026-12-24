// Scrolls to an element and flashes it.
export function flash(element: HTMLElement) {
	element.scrollIntoView({ behavior: 'smooth', block: 'center' })
	element.animate(
		[{ backgroundColor: 'var(--color-primary-100)' }, { backgroundColor: '' }],
		{ duration: 1600 }
	)
}
