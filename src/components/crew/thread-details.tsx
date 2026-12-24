import { useQuery } from '@tanstack/react-query'
import { useIsMobile } from '@/hooks/use-mobile'
import { documentsQuery } from '@/lib/crew'
import { cardsWaitingText, type ThreadRow } from '@/lib/open-threads'
import { documentIds } from '@/lib/refs'
import { SidePanel } from './side-panel'
import { DocumentList } from './details-panel'
import { ProjectChip } from './crew-parts'
import { useOpenedLine } from './open-threads'
import { ThreadItems } from './thread-items'
import { Section } from './workspace-parts'

export function ThreadDetailsPanel({
	row,
	shownItem,
	onClose,
}: {
	row: ThreadRow
	// The item a link led to.
	shownItem?: number
	onClose: () => void
}) {
	const opened = useOpenedLine(row)
	// The panel covers the thread on a phone (SidePanelSlot).
	const isMobile = useIsMobile()
	const linked = new Set(
		[row.root, ...row.replies].flatMap((message) => documentIds(message.body))
	)
	const { data: documents = [] } = useQuery({
		...documentsQuery(),
		select: (all) => all.filter((doc) => linked.has(doc.id)),
	})
	const source = row.thread.source
	return (
		<SidePanel
			title="Thread details"
			testId="thread-details"
			testKey={row.root.id}
			onClose={onClose}
		>
			<div className="space-y-6">
				<ThreadItems
					row={row}
					shownItem={shownItem}
					onFollow={isMobile ? onClose : undefined}
				/>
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
						{row.waiting > 0 && <p>{cardsWaitingText(row.waiting)}</p>}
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
