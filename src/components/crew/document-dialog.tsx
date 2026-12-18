import { Suspense, useState } from 'react'
import {
	useNavigate,
	useRouter,
	useRouterState,
	useSearch,
} from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Loader } from '@/components/ui/loader'
import { READY_ROOM } from '../../../shared/crew'
import { documentQuery, documentsQuery } from '@/lib/crew'
import { DocumentView } from './document-view'
import { HandbookSuggestions } from './handbook-panel'
import { Empty } from './workspace-parts'

export function useCloseDocument() {
	const router = useRouter()
	const navigate = useNavigate()
	const pushed = useRouterState({
		select: (state) => state.location.state.documentOver,
	})
	return () => {
		if (pushed) return router.history.back()
		void navigate({
			to: '.',
			search: (prev: Record<string, unknown>) => {
				const { doc: _, ...rest } = prev
				return rest
			},
			replace: true,
		})
	}
}

// The one document viewer: whatever `?doc=` names on any page, over that
// page, which stays as it was underneath.
export function DocumentDialog() {
	const doc = useSearch({ from: '/_admin', select: (search) => search.doc })
	const close = useCloseDocument()
	// The last document stays drawn while the dialog fades out.
	const [shown, setShown] = useState(doc)
	if (doc !== undefined && doc !== shown) setShown(doc)
	return (
		<Dialog
			open={doc !== undefined}
			onOpenChange={(open) => {
				if (!open) close()
			}}
		>
			<DialogContent
				data-testid="document-dialog"
				data-key={shown}
				className="flex max-h-[min(60rem,92dvh)] max-w-[min(46rem,96%)] flex-col gap-0 p-0 outline-hidden max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-none max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0"
			>
				{shown !== undefined && (
					<Suspense
						fallback={
							<>
								<DialogTitle className="sr-only">Document</DialogTitle>
								<Loader className="mx-auto my-16 opacity-50" />
							</>
						}
					>
						<DocumentBody id={shown} />
					</Suspense>
				)}
			</DialogContent>
		</Dialog>
	)
}

// The document loads here, not by suspending, so a failed load shows in the
// dialog instead of replacing the whole layout.
function DocumentBody({ id }: { id: number }) {
	const list = useQuery({
		...documentsQuery(),
		select: (documents) => documents.find((item) => item.id === id),
	})
	const document = useQuery({ ...documentQuery(id), enabled: !!list.data })
	const error = list.error ?? document.error
	if (error)
		return <Notice title="This document did not load" text={error.message} />
	if (list.isSuccess && !list.data) {
		return (
			<Notice title="No such document" text={`No document has the id ${id}.`} />
		)
	}
	if (!document.data) {
		return (
			<>
				<DialogTitle className="sr-only">Document</DialogTitle>
				<Loader className="mx-auto my-16 opacity-50" />
			</>
		)
	}
	return (
		// A link inside one document replaces `?doc=`; a fresh view for the
		// next one starts it in read mode, not in the last one's editor.
		<DocumentView key={id} id={id}>
			{list.data?.room === READY_ROOM && <HandbookSuggestions document={id} />}
		</DocumentView>
	)
}

function Notice({ title, text }: { title: string; text: string }) {
	return (
		<div className="space-y-3 p-6">
			<DialogTitle>{title}</DialogTitle>
			<Empty>{text}</Empty>
		</div>
	)
}
