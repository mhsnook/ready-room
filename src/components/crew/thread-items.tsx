import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSettleItem } from '@/lib/crew'
import { useFlashItem } from '@/lib/flash'
import type { ThreadRow } from '@/lib/open-threads'
import { placeLink } from '@/lib/room-tabs'
import { cn } from '@/lib/utils'
import {
	displayName,
	undecided,
	type PullRequestItemType,
	type ThreadType,
} from '../../../shared/crew'
import {
	parkedStateLabels,
	type ListedType,
} from '../../../shared/pull-request-items'
import { listTypes } from '../../../shared/thread-lists'
import { CrewText } from './crew-parts'
import { ListOutcome } from './list-outcome'
import { MessageRef } from './message-ref'
import {
	draftOf,
	ItemLine,
	outcomeOf,
	OutcomePicker,
	type OutcomeDraft,
} from './outcome-picker'
import { Section } from './workspace-parts'

const { title, name } = listTypes.pullRequest

// How many of the items a thread's pull request left wait for an outcome.
export function ToDecide({
	thread,
}: {
	thread: Pick<ThreadType, 'pullRequest'>
}) {
	const count = undecided(thread).length
	if (!count) return null
	return (
		<span
			className="text-warning-800 text-meta shrink-0 font-medium"
			data-testid="thread-to-decide"
		>
			{count} to decide
		</span>
	)
}

// Outside the thread's room: opens it there, with the sidebar on the first.
export function ToDecideLink({
	thread,
	className,
	tabIndex,
}: {
	thread: Pick<ThreadType, 'pullRequest' | 'place' | 'root'>
	className?: string
	tabIndex?: number
}) {
	const [first] = undecided(thread)
	if (!first) return null
	return (
		<Link
			{...placeLink(thread.place)}
			search={{ thread: thread.root.id, item: first.id }}
			className={cn('hover:underline', className)}
			tabIndex={tabIndex}
			data-testid="thread-to-decide-link"
		>
			<ToDecide thread={thread} />
		</Link>
	)
}

// Where a parked item stands on the parked list.
export function OnTheList({ listed }: { listed: ListedType }) {
	return (
		<div
			className="text-muted-foreground text-meta"
			data-testid="thread-item-listed"
			data-state={listed.state}
		>
			<CrewText
				text={`${parkedStateLabels[listed.state]}${listed.issue ? ` as ${listed.issue}` : ''} on the list`}
			/>
		</div>
	)
}

// In a thread's sidebar: what its pull request left, each with its outcome
// or a way to give it one.
export function ThreadItems({
	row,
	shownItem,
	onFollow,
}: {
	row: ThreadRow
	shownItem: number | undefined
	// Before a link in the list goes to a message in the thread.
	onFollow?: () => void
}) {
	const list = useFlashItem(shownItem)
	const { pullRequest } = row.thread
	if (!pullRequest.length) return null
	const left = undecided(row.thread).length
	return (
		<Section title={`${title} · ${left ? `${left} to decide` : 'all settled'}`}>
			<ul ref={list} className="divide-y" data-testid="thread-items">
				{pullRequest.map((item) => (
					<ThreadItem
						// An item settled elsewhere, such as by filing a draft, drops
						// what was picked here.
						key={`${item.id} ${JSON.stringify(item.to)}`}
						root={row.root.id}
						item={item}
						open={!row.closedAt}
						draftCard={
							row.replies.find(
								(reply) =>
									!reply.answer && reply.card?.covers?.includes(item.id)
							)?.id
						}
						onFollow={onFollow}
					/>
				))}
			</ul>
		</Section>
	)
}

// The heading an item sat under, and a link to where it was written.
export function ItemSource({
	heading,
	href,
	children,
}: {
	heading: string | null
	href: string
	children: ReactNode
}) {
	return (
		<>
			{heading && `${heading} · `}
			<a
				href={href}
				target="_blank"
				rel="noreferrer"
				className="inline-flex items-center gap-0.5 hover:underline"
			>
				{children}
				<ExternalLink className="size-3" />
			</a>
		</>
	)
}

export function ThreadItem({
	root,
	item,
	open,
	draftCard,
	onFollow,
}: {
	root: string
	item: PullRequestItemType
	open: boolean
	// The message with a GitHub draft that holds the item, not filed yet.
	draftCard?: string
	onFollow?: () => void
}) {
	const settle = useSettleItem()
	const [picked, setPicked] = useState<OutcomeDraft | null>(null)
	const { proposal } = item
	const draft = picked ?? draftOf(item.text, proposal?.to ?? null)
	const to = outcomeOf(draft)
	const choosing = open && (!item.to || !!picked)
	return (
		<li
			className="space-y-1.5 rounded py-3 text-sm first:pt-0"
			data-testid="thread-item"
			data-state={item.to?.as ?? 'waiting'}
			data-key={item.id}
		>
			<ItemLine id={item.id} text={item.text} />
			<p className="text-muted-foreground text-xs">
				<ItemSource heading={item.heading} href={item.source}>
					on GitHub
				</ItemSource>
			</p>
			{!item.to && proposal && (
				<div
					className="bg-muted/60 rounded px-2 py-1 text-xs"
					data-testid="thread-item-proposal"
				>
					<CrewText
						text={`${displayName(proposal.by)} proposes: ${name(proposal.to)}. ${proposal.why}`}
					/>
				</div>
			)}
			{!item.to && draftCard && (
				<p className="text-xs">
					In a draft for GitHub:{' '}
					<MessageRef
						id={draftCard}
						className="text-primary-700 underline"
						testId="thread-item-draft"
						onFollow={onFollow}
					>
						read and file it
					</MessageRef>
				</p>
			)}
			<div className="flex flex-wrap items-start gap-2">
				<ListOutcome
					list="pullRequest"
					to={item.to}
					state={choosing ? 'waiting' : 'settled'}
					picker={
						<OutcomePicker id={item.id} draft={draft} onChange={setPicked} />
					}
				/>
				{!choosing && item.listed && <OnTheList listed={item.listed} />}
				{choosing && (
					<Button
						size="sm"
						disabled={!to || settle.isPending}
						data-testid="thread-item-settle"
						onClick={() =>
							to &&
							settle.mutate(
								{ root, id: item.id, to },
								{ onSuccess: () => setPicked(null) }
							)
						}
					>
						{to && !picked ? 'Accept' : 'Settle'}
					</Button>
				)}
				{picked && (
					<Button
						size="sm"
						variant="ghost"
						data-testid="thread-item-cancel"
						onClick={() => setPicked(null)}
					>
						Cancel
					</Button>
				)}
				{!choosing && open && (
					<Button
						size="sm"
						variant="ghost"
						className="-my-1"
						data-testid="thread-item-change"
						onClick={() => setPicked(draftOf(item.text, item.to))}
					>
						Change
					</Button>
				)}
			</div>
		</li>
	)
}
