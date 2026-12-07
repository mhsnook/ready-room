import { useEffect, useState } from 'react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import {
	useQuery,
	useQueryClient,
	useSuspenseQuery,
} from '@tanstack/react-query'
import { MessageSquare, MessageSquarePlus, MessagesSquare } from 'lucide-react'
import { ComposeBar } from '@/components/ui/compose-bar'
import { MessageScroller } from '@/components/ui/message-scroller'
import { toastError } from '@/components/ui/sonner'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
	activeCrew,
	displayName,
	threadPlace,
	type CrewKey,
	type CrewMessageType,
	type RoomKey,
} from '../../../shared/crew'
import {
	isWorkingIn,
	markThreadSeen,
	threadSeenHere,
	roomQuery,
	threadConversation,
	threadQuery,
	usePostInThread,
	useStartThread,
} from '@/lib/crew'
import { newThreadDraft } from '@/lib/drafts'
import { withThread } from '@/lib/room-tabs'
import type { ThreadRow } from '@/lib/open-threads'
import { plural } from '../../../shared/standards'
import { WorkingMarker } from './crew-parts'
import { LiveRuns, useRunParts } from './run-steps'
import { RoomTimeline } from './room-timeline'
import { StreamingReply, useStreamingLength } from './streaming-reply'
import { AddressBar } from './address-bar'
import { useComposer } from './composer'

const repliesText = (count: number) => plural(count, 'reply', 'replies')

const cardsWaitingText = (count: number) =>
	plural(count, 'card waiting', 'cards waiting')

// Opens a thread beside its room, by the URL, so a thread has an address
// and the back button closes it.
export function useOpenThread() {
	const navigate = useNavigate()
	return (room: RoomKey, root: string | null, replace = false) =>
		void navigate({
			to: '/room/$room',
			params: { room },
			search: withThread(root),
			replace,
		})
}

// Under a thread's first message in the room's timeline.
export function ThreadFooter({ row }: { row: ThreadRow }) {
	return (
		<Link
			to="/room/$room"
			params={{ room: row.room }}
			search={withThread(row.root.id)}
			className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs"
			data-testid="crew-dm-thread-footer"
			data-key={row.root.id}
		>
			<MessagesSquare className="size-3.5" />
			Thread · {repliesText(row.replyCount)}
			{row.unread > 0 && (
				<span className="text-primary-700 font-semibold">
					· {row.unread} new
				</span>
			)}
			{row.waiting > 0 && (
				<span data-testid="crew-dm-thread-cards">
					· {cardsWaitingText(row.waiting)}
				</span>
			)}
			{row.closedAt ? ' · closed' : ''}
		</Link>
	)
}

// "Start a thread" on a message in an agent's own room.
export function StartThreadButton({
	room,
	message,
}: {
	room: RoomKey
	message: CrewMessageType
}) {
	const start = useStartThread()
	const open = useOpenThread()
	return (
		<button
			type="button"
			className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs opacity-0 group-hover/message:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100"
			disabled={start.isPending}
			data-testid="crew-start-thread"
			data-key={message.id}
			onClick={() =>
				// The message gets the thread's footer in place of this button,
				// which unmounts it before a mutate callback would run.
				void start
					.mutateAsync({
						room,
						start: { from: 'message', messageId: message.id },
						body: '',
						images: [],
					})
					.then(
						(thread) => open(room, thread.root.id),
						(error: Error) => toastError(error.message)
					)
			}
		>
			<MessageSquare className="size-3" /> Start a thread
		</button>
	)
}

// "Take to a thread" on a message in a shared room: a thread in the chosen
// agent's room, linked back to the message.
export function TakeToThreadMenu({ message }: { message: CrewMessageType }) {
	const start = useStartThread()
	const open = useOpenThread()
	const take = (room: CrewKey) =>
		void start
			.mutateAsync({
				room,
				start: { from: 'project', messageId: message.id },
				body: '',
				images: [],
			})
			.then(
				(thread) => open(thread.agent, thread.root.id),
				(error: Error) => toastError(error.message)
			)
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs opacity-0 group-hover/message:opacity-100 focus:opacity-100 data-popup-open:opacity-100 [@media(hover:none)]:opacity-100"
				disabled={start.isPending}
				data-testid="crew-take-to-thread"
				data-key={message.id}
			>
				<MessageSquare className="size-3" /> Take to a thread
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				<DropdownMenuLabel>A thread in whose room?</DropdownMenuLabel>
				{activeCrew.map((key) => (
					<DropdownMenuItem
						key={key}
						data-testid="crew-take-to-thread-agent"
						data-key={key}
						onClick={() => take(key)}
					>
						{displayName(key)}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

// A thread's messages and its compose bar. While it is open, the thread
// counts as read.
export function ThreadBody({
	room,
	root,
	myAuthor,
}: {
	room: RoomKey
	root: string
	myAuthor: string
}) {
	const queryClient = useQueryClient()
	const { data } = useSuspenseQuery(threadQuery(room))
	const thread = data.threads.find((one) => one.root.id === root)
	const replies = data.replies[root] ?? []
	const [newSince] = useState(thread?.seenAt ?? null)
	useEffect(() => {
		void markThreadSeen(queryClient, room, root, false)
		return () => void markThreadSeen(queryClient, room, root, true)
	}, [queryClient, room, root])
	useEffect(() => {
		if (replies.length) threadSeenHere(queryClient, room, root)
	}, [queryClient, room, root, replies.length])
	if (!thread) {
		return (
			<p className="text-muted-foreground p-4 text-sm">
				This thread is not in {displayName(room)}&apos;s room.
			</p>
		)
	}
	return (
		<>
			<ThreadScroll
				agent={room}
				messages={[thread.root, ...replies]}
				shown={threadConversation(root)}
				myAuthor={myAuthor}
				newSince={newSince}
				root={root}
			/>
			{thread.closedAt ? (
				<p
					className="text-muted-foreground border-t px-4 py-3 text-center text-sm"
					data-testid="crew-dm-thread-closed"
				>
					This thread is closed.
				</p>
			) : (
				<ThreadCompose room={room} root={root} myAuthor={myAuthor} />
			)}
		</>
	)
}

// A thread's messages, with what `agent` is doing in the conversation
// `shown` as it works.
export function ThreadScroll({
	agent,
	messages,
	shown,
	myAuthor,
	newSince,
	root,
}: {
	agent: CrewKey
	messages: Array<CrewMessageType>
	shown: (conversation: string) => boolean
	myAuthor: string
	newSince: string | null
	root: string
}) {
	const { data: crewRoom } = useQuery(roomQuery())
	const working = isWorkingIn(crewRoom?.statuses[agent], shown) ? [agent] : []
	const runs = useRunParts(messages, [agent], shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const streamed = useStreamingLength(agent, root)
	return (
		<MessageScroller
			className="min-h-0 flex-1"
			dependency={messages.length + working.length + liveSteps + streamed}
		>
			<RoomTimeline
				messages={messages}
				myAuthor={myAuthor}
				newSince={newSince}
				runs={runs}
			/>
			<WorkingMarker agents={working} />
			<LiveRuns runs={runs.live} thread={root} />
			<StreamingReply agent={agent} thread={root} />
		</MessageScroller>
	)
}

function ThreadCompose({
	room,
	root,
	myAuthor,
}: {
	room: RoomKey
	root: string
	myAuthor: string
}) {
	const post = usePostInThread(room, root, myAuthor)
	const composer = useComposer(threadPlace(root))
	const send = (body: string) => {
		const { images, onError } = composer.take(body)
		void post.mutateAsync({ body, images }).catch(onError)
	}
	return (
		<div className="w-full px-4 pt-2 pb-3">
			<ComposeBar
				{...composer.barProps}
				onSend={send}
				focusWhen
				placeholder={`Reply in this thread with ${displayName(room)}`}
				inputTestId="thread-compose-input"
				sendTestId="thread-compose-send"
			/>
		</div>
	)
}

// The tab + opens. Its first message starts a thread with the room's agent.
export function NewThreadPane({
	room,
	onStarted,
}: {
	room: RoomKey
	onStarted: (root: string) => void
}) {
	const start = useStartThread()
	const router = useRouter()
	const composer = useComposer(newThreadDraft(room))
	const send = (body: string) => {
		const { images, onError } = composer.take(body)
		const sentFrom = router.state.location.href
		void start
			.mutateAsync({ room, start: { from: 'compose' }, body, images })
			.then((thread) => {
				// The admin may have gone elsewhere while it started.
				if (router.state.location.href === sentFrom) onStarted(thread.root.id)
			}, onError)
	}
	return (
		<>
			<AddressBar
				icon={<MessageSquarePlus />}
				title="New thread"
				about={`with ${displayName(room)}`}
				menu={false}
			/>
			<div
				className="text-muted-foreground m-auto flex max-w-sm flex-col items-center gap-2 p-6 text-center text-sm"
				data-testid="new-thread"
			>
				<MessagesSquare className="size-6" />
				Work that needs its own back-and-forth. Your first message starts the
				thread, and {displayName(room)} answers here.
			</div>
			<div className="w-full px-4 pt-2 pb-3">
				<ComposeBar
					{...composer.barProps}
					onSend={send}
					busy={composer.barProps.busy || start.isPending}
					focusWhen
					placeholder={`Start a thread with ${displayName(room)}`}
					inputTestId="new-thread-input"
					sendTestId="new-thread-send"
				/>
			</div>
		</>
	)
}
