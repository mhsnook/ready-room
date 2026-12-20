import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useReopenThread } from '@/lib/crew'
import { cardsWaitingText, type ThreadRow } from '@/lib/open-threads'
import { documentIds } from '@/lib/refs'
import { placeLink, withThread } from '@/lib/room-tabs'
import { plural } from '../../../shared/standards'
import type { CrewMessageType } from '../../../shared/crew'

// Its `data-state`: closed from a wrap-up card, which left an outcome, or
// from anywhere else.
export type ReceiptStateType = 'wrapped' | 'closed'

// What the thread held: its words, its cards, and the documents linked in
// it, each counted once.
export function receiptCounts(messages: ReadonlyArray<CrewMessageType>) {
	return {
		messages: messages.filter((message) => !message.receipt && !message.card)
			.length,
		cards: messages.filter((message) => message.card).length,
		documents: new Set(messages.flatMap((message) => documentIds(message.body)))
			.size,
	}
}

// "4 days", "3 hours", "under an hour".
export function openFor(from: string, to: string) {
	const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000
	if (hours < 1) return 'under an hour'
	if (hours < 24) return plural(Math.floor(hours), 'hour', 'hours')
	return plural(Math.floor(hours / 24), 'day', 'days')
}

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
	const { outcome } = row.thread.brief
	const state: ReceiptStateType = outcome === null ? 'closed' : 'wrapped'
	const counts = receiptCounts([row.root, ...row.replies])
	return (
		<div
			className="bg-muted/50 mt-1.5 w-full max-w-xl space-y-1.5 rounded-lg border px-3 py-2 text-sm"
			data-testid="thread-receipt"
			data-state={state}
			data-key={row.root.id}
		>
			<p className="flex min-w-0 items-center gap-1.5">
				<Check className="text-muted-foreground size-4 shrink-0" />
				<span className="truncate font-medium">{row.title}</span>
			</p>
			<p className="text-muted-foreground text-meta">
				Open {openFor(row.thread.at, row.closedAt ?? row.thread.at)} ·{' '}
				{plural(counts.messages, 'message', 'messages')} ·{' '}
				{plural(counts.cards, 'card', 'cards')} ·{' '}
				{plural(counts.documents, 'document', 'documents')}
			</p>
			<p className={cn(!outcome && 'text-muted-foreground italic')}>
				{outcome ?? 'Closed without a wrap-up'}
			</p>
			<div className="flex items-center gap-3 text-xs">
				{linked && (
					<Link
						{...placeLink(row.place)}
						search={withThread(row.root.id)}
						className="text-primary-700 hover:underline"
						data-testid="thread-receipt-read"
					>
						Read the thread
						{row.waiting > 0 && ` · ${cardsWaitingText(row.waiting)}`}
					</Link>
				)}
				<Button
					size="sm"
					variant="ghost"
					className="ms-auto h-7"
					disabled={reopen.isPending}
					data-testid="thread-receipt-reopen"
					onClick={() => reopen.mutate(row.root.id)}
				>
					Reopen
				</Button>
			</div>
		</div>
	)
}
