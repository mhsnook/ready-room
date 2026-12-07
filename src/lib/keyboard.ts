// Whether the admin's last move was a key pressed in a toolbar, such as Open
// threads' list or a room's tab strip. A choice made there leaves the cursor
// in place, so the arrow keys can carry on through the toolbar; a choice
// made anywhere else, or with a pointer, may move it.
let inToolbar = false

if (typeof window !== 'undefined') {
	window.addEventListener(
		'keydown',
		(event) =>
			(inToolbar =
				event.target instanceof Element &&
				!!event.target.closest('[data-slot="toolbar"]')),
		true
	)
	window.addEventListener('pointerdown', () => (inToolbar = false), true)
}

export const choosingInToolbar = () => inToolbar
