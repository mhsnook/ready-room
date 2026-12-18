import { Children, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toastError } from '@/components/ui/sonner'
import { threadRootOf, type PlaceType } from '../../../shared/crew'
import { adminFetch } from '@/lib/api'
import { messageElementId } from '@/lib/crew'
import { placeLink } from '@/lib/room-tabs'

// Scrolls to a message on this page and flashes it; false when the page
// does not show it.
export function flashMessage(id: string) {
	const target = document.getElementById(messageElementId(id))
	if (!target) return false
	target.scrollIntoView({ behavior: 'smooth', block: 'center' })
	target.animate(
		[{ backgroundColor: 'var(--color-primary-100)' }, { backgroundColor: '' }],
		{ duration: 1600 }
	)
	return true
}

// The room or thread loads its messages after the navigation.
async function flashOnceShown(id: string) {
	for (let tries = 0; tries < 20; tries++) {
		if (flashMessage(id)) return true
		await new Promise((resolve) => setTimeout(resolve, 150))
	}
	return false
}

// A `msg:` link: opens the room or thread the message is in, and flashes it.
export function MessageRef({
	id,
	children,
}: {
	id: string
	children: ReactNode
}) {
	const navigate = useNavigate()
	const open = async () => {
		if (flashMessage(id)) return
		try {
			const { place } = (await adminFetch(
				`crew/messages/${encodeURIComponent(id)}/place`
			)) as { place: string }
			const root = threadRootOf(place)
			await navigate(
				root
					? { to: '/threads', search: { thread: root } }
					: placeLink(place as PlaceType)
			)
			if (!(await flashOnceShown(id))) {
				toastError('That message is further back than the room shows')
			}
		} catch (error) {
			toastError(error instanceof Error ? error.message : String(error))
		}
	}
	return (
		<button
			type="button"
			className="text-primary-700 cursor-pointer underline"
			onClick={() => void open()}
			data-testid="crew-message-link"
			data-key={id}
		>
			{Children.count(children) ? children : 'a message'}
		</button>
	)
}
