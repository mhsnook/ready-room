import { useQuery } from '@tanstack/react-query'
import { ChevronDown, X, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { plural } from '../../../shared/standards'
import {
	chipState,
	displayName,
	type ChipStateType,
	type CrewMessageType,
	type FavourType,
} from '../../../shared/crew'
import {
	favourConversation,
	favoursByRoot,
	threadCardsWaiting,
	threadsQuery,
	threadUnread,
	useCloseFavour,
	useFavourOpen,
	useThreadSeen,
} from '@/lib/crew'
import { RoomTimeline } from './room-timeline'
import { LiveRuns, useRunParts } from './run-steps'

const closedLabel: Record<string, string> = {
	thread: 'Closed with its thread',
	admin: 'Closed by you',
	migrated: 'Closed',
}

export function chipLabel(
	state: ChipStateType,
	favour: Pick<FavourType, 'helper' | 'closedBy'>
) {
	const helper = displayName(favour.helper)
	switch (state) {
		case 'refused':
			return `Not passed to ${helper}: the crew woke each other too often this hour`
		case 'working':
			return `Asked ${helper} · working`
		case 'replied':
			return `${helper} replied`
		case 'done':
			return `${helper} answered`
		case 'lapsed':
			return `${helper} could not answer`
		case 'undelivered':
			return `${helper} replied; the reply did not reach the asker yet`
		case 'closed':
			return closedLabel[favour.closedBy ?? 'migrated'] ?? 'Closed'
	}
}

// A favour's chip, under the note that asked it: its state, the helper,
// how many replies, and what waits on the admin. Open, it shows the replies
// and the helper's steps.
export function FavourChipFace({
	favour,
	replies,
	unread,
	waiting,
	open,
	onToggle,
	onClose,
}: {
	favour: Pick<FavourType, 'state' | 'turn' | 'closedBy' | 'helper'>
	replies: number
	unread: number
	waiting: number
	open: boolean
	onToggle?: () => void
	onClose?: () => void
}) {
	const state = chipState(favour)
	return (
		<div
			className={cn(
				'bg-muted text-muted-foreground inline-flex max-w-full items-center gap-1 rounded-md border text-xs',
				state === 'refused' && 'border-dashed'
			)}
			data-testid="crew-favour"
			data-state={state}
		>
			<button
				type="button"
				className="hover:text-foreground inline-flex min-w-0 items-center gap-1.5 px-2 py-1 text-start"
				aria-expanded={open}
				disabled={!onToggle}
				data-testid="crew-favour-toggle"
				onClick={onToggle}
			>
				<Zap
					className={cn(
						'size-3.5 shrink-0',
						state === 'working' && 'text-primary-700 animate-pulse'
					)}
				/>
				<span className="truncate">{chipLabel(state, favour)}</span>
				{replies > 0 && (
					<span className="shrink-0">
						· {plural(replies, 'reply', 'replies')}
					</span>
				)}
				{unread > 0 && (
					<span className="bg-primary-700 text-primary-foreground shrink-0 rounded-full px-1.5 font-semibold">
						{unread} new
					</span>
				)}
				{waiting > 0 && (
					<span
						className="shrink-0 font-semibold text-amber-700"
						data-testid="crew-favour-waiting"
					>
						· Waiting on you
					</span>
				)}
				{onToggle && (
					<ChevronDown
						className={cn('size-3.5 shrink-0', open && 'rotate-180')}
					/>
				)}
			</button>
			{onClose && (
				<button
					type="button"
					className="hover:text-foreground border-s px-1.5 py-1"
					title="Close favour"
					data-testid="crew-favour-close"
					onClick={onClose}
				>
					<X className="size-3.5" />
					<span className="sr-only">Close favour</span>
				</button>
			)}
		</div>
	)
}

// The favour asked by the note `root`, if it asked one.
export function FavourChip({
	root,
	myAuthor,
}: {
	root: string
	myAuthor: string
}) {
	const { data } = useQuery({
		...threadsQuery(),
		select: (list) => {
			const favour = favoursByRoot(list).get(root)
			return favour ? { favour, replies: list.replies[root] ?? [] } : null
		},
	})
	if (!data) return null
	return <OpenableFavour {...data} myAuthor={myAuthor} />
}

function OpenableFavour({
	favour,
	replies,
	myAuthor,
}: {
	favour: FavourType
	replies: Array<CrewMessageType>
	myAuthor: string
}) {
	const [open, setOpen] = useFavourOpen(favour.root.id, favour.state === 'open')
	const close = useCloseFavour()
	const said = replies.filter((reply) => !reply.receipt)
	return (
		<div className="space-y-2" data-key={favour.root.id}>
			<FavourChipFace
				favour={favour}
				replies={said.length}
				unread={open ? 0 : threadUnread(favour, replies, myAuthor)}
				waiting={threadCardsWaiting(replies)}
				open={open}
				onToggle={favour.state === 'refused' ? undefined : () => setOpen(!open)}
				onClose={
					favour.state === 'open' && !close.isPending
						? () => close.mutate(favour.root.id)
						: undefined
				}
			/>
			{open && (
				<div className="border-s-2 ps-3" data-testid="crew-favour-replies">
					<FavourReplies
						root={favour.root.id}
						helper={favour.helper}
						replies={replies}
						myAuthor={myAuthor}
					/>
				</div>
			)}
		</div>
	)
}

// Mounted only while the chip is open, so a folded favour follows no runs.
function FavourReplies({
	root,
	helper,
	replies,
	myAuthor,
}: {
	root: string
	helper: FavourType['helper']
	replies: Array<CrewMessageType>
	myAuthor: string
}) {
	const runs = useRunParts(replies, [helper], favourConversation(root))
	useThreadSeen(root, replies.length)
	return (
		<>
			{replies.length ? (
				<RoomTimeline
					messages={replies}
					myAuthor={myAuthor}
					newSince={null}
					runs={runs}
					className="max-w-none px-0 py-1 md:px-0"
					readAloud={false}
				/>
			) : (
				!runs.live.length && (
					<p className="text-muted-foreground text-sm">No reply yet.</p>
				)
			)}
			<LiveRuns runs={runs.live} />
		</>
	)
}
