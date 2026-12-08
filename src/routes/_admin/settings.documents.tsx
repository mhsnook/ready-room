import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import {
	documentRoomName,
	READY_ROOM,
	roomKeys,
	roomNames,
} from '../../../shared/crew'
import { documentsQuery } from '@/lib/crew'
import { documentStatus } from '@/lib/documents'
import { DocumentLink } from '@/components/crew/document-link'
import { OwnerFilter, SearchFilter } from '@/components/crew/settings-picker'

type DocumentsSearch = { owner?: string; q?: string }

const rooms = [
	{ value: '', label: 'Every room' },
	...roomKeys.map((room) => ({ value: room, label: roomNames[room] })),
	{ value: READY_ROOM, label: documentRoomName(READY_ROOM) },
]

export const Route = createFileRoute('/_admin/settings/documents')({
	validateSearch: (search: Record<string, unknown>): DocumentsSearch => ({
		owner: typeof search.owner === 'string' ? search.owner : undefined,
		q: typeof search.q === 'string' && search.q ? search.q : undefined,
	}),
	component: DocumentsTab,
})

// Every room's documents, the handbook's included. One opens in the
// document dialog, with its revisions.
function DocumentsTab() {
	const { owner, q } = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const setSearch = (change: DocumentsSearch) =>
		void navigate({ search: (prev) => ({ ...prev, ...change }), replace: true })
	const { data: documents } = useSuspenseQuery(documentsQuery())
	const shown = documents.filter(
		(doc) =>
			(!owner || doc.room === owner) &&
			(!q || doc.name.toLowerCase().includes(q.toLowerCase()))
	)
	return (
		<div className="max-w-3xl space-y-5">
			<div className="flex flex-wrap gap-2">
				<OwnerFilter
					value={owner}
					options={rooms}
					onChange={(next) => setSearch({ owner: next })}
				/>
				<SearchFilter value={q} onChange={(next) => setSearch({ q: next })} />
			</div>
			{shown.length ? (
				<ul className="space-y-2" data-testid="settings-documents">
					{shown.map((doc) => (
						<li key={doc.id}>
							<DocumentLink
								doc={doc.id}
								className="bg-card flex items-start gap-3 rounded border p-3 hover:bg-neutral-50"
								data-testid="settings-document"
								data-key={doc.id}
							>
								<FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" />
								<span className="min-w-0 text-sm">
									<span className="font-semibold">{doc.name}</span>
									<span className="text-muted-foreground block text-xs">
										{documentRoomName(doc.room)} · {documentStatus(doc)}
									</span>
								</span>
							</DocumentLink>
						</li>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					{owner || q ? 'Nothing matches.' : 'No documents yet.'}
				</p>
			)}
		</div>
	)
}
