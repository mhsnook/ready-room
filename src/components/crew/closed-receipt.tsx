import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useReopenThread } from '@/lib/crew'
import { cardsWaitingText, type ThreadRow } from '@/lib/open-threads'
import { placeLink, withThread } from '@/lib/room-tabs'
import { plural } from '../../../shared/standards'
import {
	receiptState,
	type CrewMessageType,
	type ReceiptStateType,
} from '../../../shared/crew'

const DOCUMENT_LINK = /\]\(doc:(\d+)\)/g

// What the thread held: its words, its cards, and the documents linked in
// it, each counted once.
export function threadCounts(
	root: CrewMessageType,
	replies: ReadonlyArray<CrewMessageType>
) {
	const all = [root, ...replies]
	const documents = new Set(
		all.flatMap((message) =>
			[...message.body.matchAll(DOCUMENT_LINK)].map((match) => match[1])
		)
	)
	return {
		messages: all.filter((message) => !message.receipt && !message.card).length,
		cards: all.filter((message) => message.card).length,
		documents: documents.size,
	}
}

// "4 days", "3 hours", "under an hour".
export function openFor(from: string, to: string) {
	const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000
	if (hours < 1) return 'under an hour'
	if (hours < 24) return plural(Math.floor(hours), 'hour', 'hours')
	return plural(Math.floor(hours / 24), 'day', 'days')
}

export type ReceiptFacts = {
	state: ReceiptStateType
	title: string
	openFor: string
	counts: ReturnType<typeof threadCounts>
	outcome: string | null
}

export const receiptFacts = (row: ThreadRow): ReceiptFacts => ({
	state: receiptState(row.thread.brief),
	title: row.title,
	openFor: openFor(row.thread.at, row.closedAt ?? row.thread.at),
	counts: threadCounts(row.root, row.replies),
	outcome: row.thread.brief.outcome,
})

// A closed thread, under its first message in the room and at its end in
// place of the compose bar. Under the first message it links to the thread.
export function ClosedReceipt({
	row,
	linked,
}: {
	row: ThreadRow
	linked: boolean
}) {
	const reopen = useReopenThread()
	return (
		<ClosedReceiptFace
			facts={receiptFacts(row)}
			read={
				linked && (
					<Link
						{...placeLink(row.place)}
						search={withThread(row.root.id)}
						className="text-primary-700 hover:underline"
						data-testid="thread-receipt-read"
					>
						Read the thread
						{row.waiting > 0 && ` · ${cardsWaitingText(row.waiting)}`}
					</Link>
				)
			}
			busy={reopen.isPending}
			onReopen={() => reopen.mutate(row.root.id)}
			rootId={row.root.id}
		/>
	)
}

export function ClosedReceiptFace({
	facts,
	read,
	busy,
	onReopen,
	rootId,
}: {
	facts: ReceiptFacts
	read: ReactNode
	busy: boolean
	onReopen: () => void
	rootId: string
}) {
	const { counts } = facts
	return (
		<div
			className="bg-muted/50 mt-1.5 w-full max-w-xl space-y-1.5 rounded-lg border px-3 py-2 text-sm"
			data-testid="thread-receipt"
			data-state={facts.state}
			data-key={rootId}
		>
			<p className="flex min-w-0 items-center gap-1.5">
				<Check className="text-muted-foreground size-4 shrink-0" />
				<span className="truncate font-medium">{facts.title}</span>
			</p>
			<p className="text-muted-foreground text-meta">
				Open {facts.openFor} · {plural(counts.messages, 'message', 'messages')}{' '}
				· {plural(counts.cards, 'card', 'cards')} ·{' '}
				{plural(counts.documents, 'document', 'documents')}
			</p>
			<p className={cn(!facts.outcome && 'text-muted-foreground italic')}>
				{facts.outcome ?? 'Closed without a wrap-up'}
			</p>
			<div className="flex items-center gap-3 text-xs">
				{read}
				<Button
					size="sm"
					variant="ghost"
					className="ms-auto h-7"
					disabled={busy}
					data-testid="thread-receipt-reopen"
					onClick={onReopen}
				>
					Reopen
				</Button>
			</div>
		</div>
	)
}
