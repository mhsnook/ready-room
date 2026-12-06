import type { ComponentProps } from 'react'
import {
	Link,
	useNavigate,
	useSearch,
	type HistoryState,
} from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { documentQuery } from '@/lib/crew'

declare module '@tanstack/react-router' {
	interface HistoryState {
		// The app pushed this entry to open a document, so closing the
		// dialog goes back rather than adding an entry.
		documentOver?: boolean
	}
}

// Opening a document (DocumentDialog) keeps the page and every other
// search param, such as an open thread. A document opened from inside
// another replaces it, so one back, or one close, leaves the dialog.
function useOpenOptions() {
	const open = useSearch({ from: '/_admin', select: (search) => search.doc })
	return (id: number) =>
		({
			to: '.',
			search: (prev: Record<string, unknown>): Record<string, unknown> => ({
				...prev,
				doc: id,
			}),
			state: (prev: HistoryState) => ({
				...prev,
				documentOver: open === undefined ? true : prev.documentOver,
			}),
			replace: open !== undefined,
		}) as const
}

// A link that opens a document in the dialog, over the page.
export function DocumentLink({
	doc,
	onPointerEnter,
	onFocus,
	...props
}: { doc: number } & Omit<ComponentProps<'a'>, 'href'>) {
	const queryClient = useQueryClient()
	const options = useOpenOptions()
	const prefetch = () => void queryClient.prefetchQuery(documentQuery(doc))
	return (
		<Link
			{...options(doc)}
			// The route's preload would load the page's own data again.
			preload={false}
			onPointerEnter={(event) => {
				prefetch()
				onPointerEnter?.(event)
			}}
			onFocus={(event) => {
				prefetch()
				onFocus?.(event)
			}}
			{...props}
		/>
	)
}

export function useOpenDocument() {
	const navigate = useNavigate()
	const options = useOpenOptions()
	return (id: number) => void navigate(options(id))
}
