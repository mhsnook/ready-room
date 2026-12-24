import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toastError } from '@/components/ui/sonner'
import { flash } from '@/lib/flash'
import { parkedQuery, usePutBackItems, useSettleItems } from '@/lib/rituals'
import { displayName } from '../../../shared/crew'
import {
	issueWord,
	itemRef,
	itemStateLabels,
} from '../../../shared/item-outcomes'
import type { ParkedItemType, ProposalType } from '../../../shared/rituals'
import { IssueLink, ItemStateChip } from './item-state'
import { MessageRef } from './message-ref'
import {
	choiceOf,
	OutcomeFields,
	proposedDraft,
	type OutcomeDraft,
} from './outcome-fields'
import { Section } from './workspace-parts'

const fail = (error: Error) => toastError(error.message)

export function useThreadItems(root: string) {
	const { data = [] } = useQuery({
		...parkedQuery(),
		select: (items) =>
			items
				.filter((item) => item.thread === root)
				.toSorted((a, b) => a.id - b.id),
	})
	return data
}

// In a follow-up thread's sidebar: what its pull request left, each with its
// outcome or a way to give it one.
export function ThreadItems({
	root,
	open,
	shownItem,
	onFollow,
}: {
	root: string
	open: boolean
	// The one a link led to.
	shownItem: number | undefined
	// Before a link in the list goes to a message in the thread.
	onFollow?: () => void
}) {
	const items = useThreadItems(root)
	if (!items.length) return null
	const waiting = items.filter((item) => item.state === 'waiting').length
	return (
		<Section
			title={`Left by the pull request · ${waiting ? `${waiting} to decide` : 'all settled'}`}
		>
			<ul className="divide-y" data-testid="thread-items">
				{items.map((item) => (
					<ThreadItem
						key={item.id}
						item={item}
						open={open}
						shown={item.id === shownItem}
						onFollow={onFollow}
					/>
				))}
			</ul>
		</Section>
	)
}

export function ThreadItem({
	item,
	open,
	shown = false,
	onFollow,
}: {
	item: ParkedItemType
	open: boolean
	shown?: boolean
	onFollow?: () => void
}) {
	const putBack = usePutBackItems()
	const entry = useFlashedEntry(shown)
	const waiting = item.state === 'waiting'
	return (
		<li
			ref={entry}
			className="space-y-1.5 rounded py-3 text-sm first:pt-0"
			data-testid="thread-item"
			data-state={item.state}
			data-key={item.id}
		>
			<div className="flex items-center gap-2">
				<span className="text-muted-foreground text-meta">
					{itemRef(item.id)}
				</span>
				<ItemStateChip state={item.state} issue={item.issue} />
				{!waiting && open && (
					<Button
						variant="ghost"
						size="icon"
						className="-my-1 ms-auto size-7"
						title="Put back to decide"
						aria-label={`Put ${itemRef(item.id)} back to decide`}
						disabled={putBack.isPending}
						data-testid="thread-item-put-back"
						onClick={() => putBack.mutate([item.id], { onError: fail })}
					>
						<Undo2 />
					</Button>
				)}
			</div>
			<p>{item.text}</p>
			<p className="text-muted-foreground text-xs">
				<ItemSource item={item} />
			</p>
			{item.proposal && (
				<Proposal proposal={item.proposal} onFollow={onFollow} />
			)}
			{waiting && open && <SettleItem item={item} />}
		</li>
	)
}

// Flashes the entry a link led to, once it is on the page.
export function useFlashedEntry(shown: boolean) {
	const entry = useRef<HTMLLIElement>(null)
	useEffect(() => {
		if (shown && entry.current) flash(entry.current)
	}, [shown])
	return entry
}

// The heading an item sat under, and a link to where it was written.
export function ItemSource({
	item,
}: {
	item: Pick<ParkedItemType, 'heading' | 'source' | 'prUrl'>
}) {
	return (
		<>
			{item.heading && `${item.heading} · `}
			<a
				href={item.source}
				target="_blank"
				rel="noreferrer"
				className="inline-flex items-center gap-0.5 hover:underline"
			>
				{item.source === item.prUrl ? 'description' : 'comment'}
				<ExternalLink className="size-3" />
			</a>
		</>
	)
}

function Proposal({
	proposal,
	onFollow,
}: {
	proposal: ProposalType
	onFollow?: () => void
}) {
	return (
		<p
			className="bg-muted/60 rounded px-2 py-1 text-xs"
			data-testid="item-proposal"
			data-key={proposal.outcome}
		>
			<span className="font-medium">
				{displayName(proposal.by)} proposes:{' '}
				{proposal.draft
					? 'File it on GitHub'
					: itemStateLabels[proposal.outcome]}
			</span>
			{proposal.issue && (
				<>
					{` ${issueWord(proposal.outcome)} `}
					<IssueLink issue={proposal.issue} />
				</>
			)}
			. {proposal.why}
			{proposal.draft && (
				<>
					{' '}
					<MessageRef
						id={proposal.draft}
						className="text-primary-700 underline"
						testId="item-proposal-draft"
						onFollow={onFollow}
					>
						Read and file the draft
					</MessageRef>
				</>
			)}
		</p>
	)
}

// Starts from the proposal, and follows it until the admin changes something.
function SettleItem({ item }: { item: ParkedItemType }) {
	const settle = useSettleItems()
	const [picked, setPicked] = useState<OutcomeDraft | null>(null)
	const draft = picked ?? proposedDraft(item)
	const choice = choiceOf(draft)
	const accepts = !picked && !!choice
	return (
		<div className="flex items-start gap-2">
			<OutcomeFields id={item.id} draft={draft} onChange={setPicked} />
			<Button
				size="sm"
				disabled={!choice || settle.isPending}
				data-testid="thread-item-settle"
				onClick={() =>
					choice &&
					settle.mutate(
						{ ids: [item.id], ...choice },
						{ onError: fail, onSuccess: () => setPicked(null) }
					)
				}
			>
				{accepts ? 'Accept' : 'Settle'}
			</Button>
		</div>
	)
}
