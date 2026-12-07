import { useQuery } from '@tanstack/react-query'
import { plural } from '../../../shared/standards'
import { documentsQuery } from '@/lib/crew'
import type { ThreadRow } from '@/lib/open-threads'
import { SidePanel } from './side-panel'
import { DocumentList } from './details-panel'
import { ProjectChip, useOpenedLine } from './open-threads'
import { Section } from './workspace-parts'

const DOCUMENT_LINK = /\]\(doc:(\d+)\)/g

// A thread's own sidebar, beside it as a room's details are beside General.
export function ThreadDetailsPanel({
	row,
	onClose,
}: {
	row: ThreadRow
	onClose: () => void
}) {
	const opened = useOpenedLine(row)
	const linked = new Set(
		[row.root, ...row.replies].flatMap((message) =>
			[...message.body.matchAll(DOCUMENT_LINK)].map(([, id]) => Number(id))
		)
	)
	const { data: documents = [] } = useQuery({
		...documentsQuery(),
		select: (all) => all.filter((doc) => linked.has(doc.id)),
	})
	const source = row.kind === 'thread' ? row.thread.source : null
	return (
		<SidePanel
			title="Thread details"
			testId="thread-details"
			testKey={row.root.id}
			onClose={onClose}
		>
			<div className="space-y-6">
				<Section title="About">
					<div className="space-y-1.5 text-sm">
						<p>{opened}</p>
						{source && (
							<p className="text-muted-foreground">“{source.excerpt}”</p>
						)}
						{row.project && (
							<div className="text-meta">
								<ProjectChip project={row.project} />
							</div>
						)}
						{row.waiting > 0 && (
							<p>{plural(row.waiting, 'card waits', 'cards wait')} on you</p>
						)}
					</div>
				</Section>
				<DocumentList
					documents={documents}
					empty="No document is linked in this thread yet."
				/>
			</div>
		</SidePanel>
	)
}
