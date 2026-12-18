import { Children, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toastError } from '@/components/ui/sonner'
import { fetchMessagePlace, messageElementId, openFavour } from '@/lib/crew'
import { messagePlaceLink } from '@/lib/room-tabs'
import { useCloseDocument } from './document-dialog'

// Scrolls to a message on this page and flashes it; false when the page
// does not show it.
function flashMessage(id: string) {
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

// A link to one message: it scrolls to the message on this page, or opens
// the room or thread the message is in, and flashes it.
export function MessageRef({
	id,
	className,
	testId = 'crew-message-link',
	children,
}: {
	id: string
	className: string
	testId?: string
	children: ReactNode
}) {
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	// A link in an open document would otherwise flash the message behind it.
	const inDocument =
		useSearch({ from: '/_admin', select: (search) => search.doc }) !== undefined
	const closeDocument = useCloseDocument()
	const open = async () => {
		if (inDocument) closeDocument()
		if (flashMessage(id)) return
		try {
			const { place, favour } = await fetchMessagePlace(id)
			if (favour) openFavour(queryClient, favour)
			await navigate(messagePlaceLink(place))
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
			className={className}
			onClick={() => void open()}
			data-testid={testId}
			data-key={id}
		>
			{Children.count(children) ? children : 'a message'}
		</button>
	)
}
