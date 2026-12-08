import { useState } from 'react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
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
	placeOf,
	threadPlace,
	type CrewKey,
	type CrewMessageType,
	type PlaceType,
	type RoomKey,
	type SharedPlaceType,
	type ThreadType,
} from '../../../shared/crew'
import {
	isWorkingIn,
	useThreadSeen,
	roomQuery,
	threadConversation,
	usePostInThread,
	useStartThread,
} from '@/lib/crew'
import { newThreadDraft } from '@/lib/drafts'
import { placeLink, withThread } from '@/lib/room-tabs'
import { cardsWaitingText, type ThreadRow } from '@/lib/open-threads'
import { plural } from '../../../shared/standards'
import { WorkingMarker } from './crew-parts'
import { LiveRuns, useRunParts } from './run-steps'
import { RoomTimeline } from './room-timeline'
import { StreamingReply, useStreamingLength } from './streaming-reply'
import { AddressBar } from './address-bar'
import { useComposer } from './composer'

const repliesText = (count: number) => plural(count, 'reply', 'replies')

// Opens a thread as a tab of the room it lives in, by the URL, so a thread
// has an address and the back button closes it.
export function useOpenThread() {
	const navigate = useNavigate()
	return (place: PlaceType, root: string | null, replace = false) =>
		void navigate({ ...placeLink(place), search: withThread(root), replace })
}

// Opens a thread once it has started, unless the admin has gone to another
// room or tab while it started.
function useOpenWhenStarted() {
	const router = useRouter()
	const open = useOpenThread()
	const here = () => {
		const { pathname, search } = router.state.location
		return `${pathname}#${(search as { thread?: string }).thread ?? ''}`
	}
	return (started: Promise<ThreadType>, replace = false) => {
		const from = here()
		return started.then((thread) => {
			if (here() !== from) return
			open(thread.place, thread.root.id, replace)
		})
	}
}

// Under a thread's first message in the room's timeline.
export function ThreadFooter({ row }: { row: ThreadRow }) {
	return (
		<Link
			{...placeLink(row.place)}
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
	const openWhenStarted = useOpenWhenStarted()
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
				void openWhenStarted(
					start.mutateAsync({
						place: placeOf(room),
						agent: room,
						start: { from: 'message', messageId: message.id },
						body: '',
						images: [],
					})
				).catch((error: Error) => toastError(error.message))
			}
		>
			<MessageSquare className="size-3" /> Start a thread
		</button>
	)
}

// "Take to a thread" on a message in a shared room: a thread with the chosen
// agent, which hangs off the message in that room.
export function TakeToThreadMenu({
	place,
	message,
}: {
	place: SharedPlaceType
	message: CrewMessageType
}) {
	const start = useStartThread()
	const openWhenStarted = useOpenWhenStarted()
	const take = (agent: CrewKey) =>
		void openWhenStarted(
			start.mutateAsync({
				place,
				agent,
				start: { from: 'message', messageId: message.id },
				body: '',
				images: [],
			})
		).catch((error: Error) => toastError(error.message))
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
				<DropdownMenuLabel>A thread with whom?</DropdownMenuLabel>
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

// What shows in place of a thread's compose bar, if anything.
function threadFoot(row: ThreadRow) {
	if (row.helper) {
		return {
			testId: 'open-thread-side-foot',
			text: row.closedAt
				? 'This favour is closed.'
				: `A favour between ${row.root.authorName} and ${displayName(row.helper)}. Only they write here.`,
		}
	}
	if (row.closedAt) {
		return { testId: 'crew-dm-thread-closed', text: 'This thread is closed.' }
	}
	return null
}

// A thread's messages, and its compose bar unless it is a favour, where
// only the two agents write. While it is open, the thread counts as read.
export function ThreadBody({
	row,
	myAuthor,
}: {
	row: ThreadRow
	myAuthor: string
}) {
	const root = row.root.id
	const agent = row.thread.agent
	const [newSince] = useState(row.thread.seenAt)
	useThreadSeen(root, row.replies.length)
	const foot = threadFoot(row)
	return (
		<>
			<ThreadScroll
				agent={agent}
				// With its favour, the note would fold the replies under itself
				// a second time.
				messages={[{ ...row.root, thread: null }, ...row.replies]}
				shown={threadConversation(root)}
				myAuthor={myAuthor}
				newSince={newSince}
				root={root}
			/>
			{foot ? (
				<p
					className="text-muted-foreground border-t px-4 py-3 text-center text-sm"
					data-testid={foot.testId}
				>
					{foot.text}
				</p>
			) : (
				<ThreadCompose agent={agent} root={root} myAuthor={myAuthor} />
			)}
		</>
	)
}

// A thread's messages, with what `agent` is doing in the conversation
// `shown` as it works.
function ThreadScroll({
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
	const streamed = useStreamingLength(agent, threadPlace(root))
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
			<StreamingReply agent={agent} place={threadPlace(root)} />
		</MessageScroller>
	)
}

function ThreadCompose({
	agent,
	root,
	myAuthor,
}: {
	agent: CrewKey
	root: string
	myAuthor: string
}) {
	const post = usePostInThread(root, myAuthor)
	const composer = useComposer(threadPlace(root), (body, images) =>
		post.mutateAsync({ body, images })
	)
	return (
		<div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-4 md:px-7">
			<ComposeBar
				{...composer.barProps}
				focusWhen
				placeholder={`Reply in this thread with ${displayName(agent)}`}
				inputTestId="thread-compose-input"
				sendTestId="thread-compose-send"
			/>
		</div>
	)
}

// The tab + opens. Its first message starts a thread with the room's agent.
export function NewThreadPane({ room }: { room: RoomKey }) {
	const start = useStartThread()
	const openWhenStarted = useOpenWhenStarted()
	const composer = useComposer(newThreadDraft(room), (body, images) =>
		openWhenStarted(
			start.mutateAsync({
				place: placeOf(room),
				agent: room,
				start: { from: 'compose' },
				body,
				images,
			}),
			// Back then skips the empty tab.
			true
		)
	)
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
			<div className="mx-auto w-full max-w-3xl px-4 pt-2 pb-4 md:px-7">
				<ComposeBar
					{...composer.barProps}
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
