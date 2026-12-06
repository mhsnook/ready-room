import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
	useQuery,
	useQueryClient,
	useSuspenseQuery,
} from '@tanstack/react-query'
import { MessageSquare, MessagesSquare, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
	projectOfPlace,
	READY_ROOM,
	type CrewKey,
	type CrewMessageType,
	type DmThreadType,
	type RoomKey,
} from '../../../shared/crew'
import {
	isWorkingIn,
	markThreadSeen,
	threadSeenHere,
	roomQuery,
	threadConversation,
	threadCardsWaiting,
	threadQuery,
	threadUnread,
	useCloseThread,
	usePostInThread,
	useStartThread,
} from '@/lib/crew'
import { shortWhen } from '@/lib/format'
import { threadTitle } from '@/lib/open-threads'
import { WorkingMarker } from './crew-parts'
import { LiveRuns, useRunParts } from './run-steps'
import { RoomTimeline } from './room-timeline'
import { StreamingReply, useStreamingLength } from './streaming-reply'
import { VoiceControls } from './voice-controls'
import { AttachImageButton, DraftImageStrip, useDraftImages } from './images'

const replyCount = (replies: Array<CrewMessageType>) => {
	const count = replies.filter((reply) => !reply.receipt).length
	return count === 1 ? '1 reply' : `${count} replies`
}

const cardsWaitingText = (count: number) =>
	count === 1 ? '1 card waiting' : `${count} cards waiting`

// Opens a thread beside its room, by the URL, so a thread has an address
// and the back button closes it.
export function useOpenThread() {
	const navigate = useNavigate()
	return (room: RoomKey, root: string | null) =>
		void navigate({
			to: '/room/$room',
			params: { room },
			search: (prev: Record<string, unknown>) => {
				const { thread: _, ...rest } = prev
				return root ? { ...rest, thread: root } : rest
			},
		})
}

// Under a thread's first message in the room's timeline.
export function ThreadFooter({
	thread,
	replies,
	myAuthor,
}: {
	thread: DmThreadType
	replies: Array<CrewMessageType>
	myAuthor: string
}) {
	const unread = threadUnread(thread, replies, myAuthor)
	const cards = threadCardsWaiting(replies)
	return (
		<Link
			to="/room/$room"
			params={{ room: thread.agent }}
			search={(prev: Record<string, unknown>) => ({
				...prev,
				thread: thread.root.id,
			})}
			className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs"
			data-testid="crew-dm-thread-footer"
			data-key={thread.root.id}
		>
			<MessagesSquare className="size-3.5" />
			Thread · {replyCount(replies)}
			{unread > 0 && (
				<span className="text-primary-700 font-semibold">· {unread} new</span>
			)}
			{cards > 0 && (
				<span data-testid="crew-dm-thread-cards">
					· {cardsWaitingText(cards)}
				</span>
			)}
			{thread.closedAt ? ' · closed' : ''}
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

// The room's threads, open ones first.
export function ThreadList({
	room,
	myAuthor,
	onClose,
}: {
	room: RoomKey
	myAuthor: string
	onClose: () => void
}) {
	const { data } = useSuspenseQuery(threadQuery(room))
	const open = useOpenThread()
	const threads = data.threads.toSorted(
		(a, b) => Number(!!a.closedAt) - Number(!!b.closedAt)
	)
	return (
		<aside
			aria-label="Threads"
			data-testid="crew-thread-list"
			className="bg-background flex h-full w-full flex-col border-s md:w-96"
		>
			<div className="flex items-center gap-2 border-b px-4 py-3">
				<h2 className="me-auto font-semibold">Threads</h2>
				<Button
					variant="ghost"
					size="icon"
					aria-label="Close Threads"
					onClick={onClose}
				>
					<X />
				</Button>
			</div>
			<div className="flex-1 overflow-y-auto">
				{threads.length ? (
					<ul className="divide-y">
						{threads.map((thread) => {
							const replies = data.replies[thread.root.id] ?? []
							const unread = threadUnread(thread, replies, myAuthor)
							const cards = threadCardsWaiting(replies)
							const last = replies.at(-1) ?? thread.root
							return (
								<li key={thread.root.id}>
									<button
										type="button"
										className="hover:bg-muted/50 w-full px-4 py-3 text-start"
										data-testid="crew-thread-list-item"
										data-key={thread.root.id}
										onClick={() => open(room, thread.root.id)}
									>
										<span className="flex items-baseline gap-2">
											<span
												className={`min-w-0 flex-1 truncate text-sm ${unread ? 'font-semibold' : ''}`}
											>
												{threadTitle(thread.root)}
											</span>
											<span className="text-muted-foreground shrink-0 text-xs">
												{shortWhen(last.at)}
											</span>
										</span>
										<span className="text-muted-foreground mt-0.5 flex gap-2 text-xs">
											{thread.project && <span>{thread.project}</span>}
											<span>{replyCount(replies)}</span>
											{unread > 0 && (
												<span className="text-primary-700 font-semibold">
													{unread} new
												</span>
											)}
											{cards > 0 && <span>{cardsWaitingText(cards)}</span>}
											{thread.closedAt && <span>closed</span>}
										</span>
									</button>
								</li>
							)
						})}
					</ul>
				) : (
					<p className="text-muted-foreground p-4 text-sm">
						No threads yet. Start one from the compose bar, or from a message.
					</p>
				)}
			</div>
		</aside>
	)
}

// One thread, beside its room on a wide screen and over it on a phone.
export function ThreadPanel({
	room,
	root,
	myAuthor,
	onClose,
}: {
	room: RoomKey
	root: string
	myAuthor: string
	onClose: () => void
}) {
	const { data } = useSuspenseQuery(threadQuery(room))
	const thread = data.threads.find((one) => one.root.id === root)
	const close = useCloseThread()
	return (
		<aside
			aria-label="Thread"
			data-testid="crew-dm-thread"
			data-key={root}
			className="bg-card flex h-full w-full flex-col border-s md:w-xl"
		>
			<div className="flex items-center gap-2 border-b px-4 py-3">
				<div className="me-auto min-w-0">
					<h2 className="truncate font-semibold">
						{thread ? threadTitle(thread.root) : 'Thread'}
					</h2>
					{thread && <ThreadOrigin thread={thread} />}
				</div>
				{thread && !thread.closedAt && (
					<Button
						variant="ghost"
						size="sm"
						disabled={close.isPending}
						data-testid="crew-dm-thread-close"
						onClick={() =>
							close.mutate(root, {
								onError: (error) => toastError(error.message),
							})
						}
					>
						Close thread
					</Button>
				)}
				<Button
					variant="ghost"
					size="icon"
					aria-label="Close Thread"
					onClick={onClose}
				>
					<X />
				</Button>
			</div>
			<ThreadBody room={room} root={root} myAuthor={myAuthor} />
		</aside>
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
			<LiveRuns runs={runs.live} />
			<StreamingReply agent={agent} thread={root} />
		</MessageScroller>
	)
}

function ThreadOrigin({ thread }: { thread: DmThreadType }) {
	const source = thread.source
	if (!source) {
		return thread.project ? (
			<p className="text-muted-foreground truncate text-xs">{thread.project}</p>
		) : null
	}
	const project = projectOfPlace(source.place)
	return (
		<p
			className="text-muted-foreground truncate text-xs"
			data-testid="crew-dm-thread-source"
		>
			From{' '}
			{project ? (
				<Link
					to="/project/$key"
					params={{ key: project }}
					className="underline"
				>
					{project}&apos;s room
				</Link>
			) : (
				<Link to="/" className="underline">
					the {source.place === READY_ROOM ? 'Ready Room' : 'room'}
				</Link>
			)}
			: {source.excerpt}
		</p>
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
	const [draft, setDraft] = useState('')
	const post = usePostInThread(room, root, myAuthor)
	const draftImages = useDraftImages()
	const send = (body: string) => {
		const images = draftImages.take()
		setDraft('')
		post.mutate(
			{ body, images },
			{
				onError: (error) => {
					toastError(error.message)
					setDraft((current) => current || body)
					draftImages.restore(images)
				},
			}
		)
	}
	return (
		<div className="w-full px-4 pt-2 pb-3">
			<ComposeBar
				value={draft}
				onValueChange={setDraft}
				onSend={send}
				{...draftImages.formProps}
				busy={draftImages.adding > 0}
				canSendEmpty={draftImages.images.length > 0}
				topSlot={
					<DraftImageStrip
						slots={draftImages.slots}
						onRemove={draftImages.remove}
					/>
				}
				startSlot={
					<>
						<AttachImageButton onFiles={draftImages.add} />
						<VoiceControls setDraft={setDraft} />
					</>
				}
				placeholder={`Reply in this thread with ${displayName(room)}`}
				inputTestId="thread-compose-input"
				sendTestId="thread-compose-send"
			/>
		</div>
	)
}
