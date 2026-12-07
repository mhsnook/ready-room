import { useEffect, useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
	Info,
	MessageSquare,
	MessageSquarePlus,
	MessagesSquare,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MessageScroller } from '@/components/ui/message-scroller'
import {
	adminAuthor,
	crew,
	displayName,
	isRoomKey,
	placeOf,
	roomNames,
	type RoomKey,
} from '../../../shared/crew'
import {
	charterQuery,
	commandQuery,
	conversationShownIn,
	isWorkingIn,
	markSeen,
	painterStylesQuery,
	roomQuery,
	threadQuery,
	workspaceQuery,
} from '@/lib/crew'
import { threadsInRoom, threadTitle } from '@/lib/open-threads'
import { projectName, projectsQuery } from '@/lib/projects'
import { hideTab, NEW_THREAD, showTab, useTabRows } from '@/lib/room-tabs'
import {
	NewThreadPane,
	StartThreadButton,
	ThreadBody,
	ThreadFooter,
	useOpenThread,
} from '@/components/crew/dm-thread'
import {
	RoomThreadList,
	ThreadAddressBar,
} from '@/components/crew/open-threads'
import {
	AgentAvatar,
	ProjectAvatar,
	WorkingMarker,
} from '@/components/crew/crew-parts'
import { LiveRuns, useRunParts } from '@/components/crew/run-steps'
import {
	StripButton,
	TabStrip,
	type TabItem,
} from '@/components/crew/tab-strip'
import { SidePanelSlot } from '@/components/crew/side-panel'
import { RoomThreadCompose } from '@/components/crew/room-thread-compose'
import { DetailsPanel, useDetailsPanel } from '@/components/crew/details-panel'
import { RoomTimeline } from '@/components/crew/room-timeline'
import {
	StreamingReply,
	useStreamingLength,
} from '@/components/crew/streaming-reply'

export const Route = createFileRoute('/_admin/room/$room')({
	// The selected tab: a thread in the room, by its first message, or a new
	// thread. Without it, General.
	validateSearch: (search: Record<string, unknown>): { thread?: string } =>
		typeof search.thread === 'string' ? { thread: search.thread } : {},
	params: {
		parse: ({ room }) => {
			if (!isRoomKey(room)) throw notFound()
			return { room }
		},
	},
	loader: ({ context, params }) =>
		Promise.all([
			context.queryClient.ensureQueryData(threadQuery(params.room)),
			context.queryClient.ensureQueryData(roomQuery()),
			context.queryClient.ensureQueryData(charterQuery(params.room)),
			...(params.room === 'command-1'
				? [context.queryClient.ensureQueryData(commandQuery())]
				: []),
			...(params.room === 'product-2'
				? [context.queryClient.ensureQueryData(painterStylesQuery())]
				: []),
			context.queryClient.ensureQueryData(workspaceQuery(params.room)),
		]),
	onEnter: ({ context, params }) =>
		void markSeen(context.queryClient, placeOf(params.room), false),
	onLeave: ({ context, params }) =>
		void markSeen(context.queryClient, placeOf(params.room), true),
	component: SubjectRoomPage,
})

function SubjectRoomPage() {
	const { room } = Route.useParams()
	// A new room is a new page: the "New since" line and the panel start over.
	return <SubjectRoom key={room} room={room} />
}

// One subject's room: General, the timeline with the officer who runs it,
// where everything that needs the admin arrives as a card, and its threads
// as tabs beside it.
function SubjectRoom({ room }: { room: RoomKey }) {
	const { me } = Route.useRouteContext()
	const { data: thread } = useSuspenseQuery(threadQuery(room))
	const { data: crewRoom } = useSuspenseQuery(roomQuery())
	const { data: projects = [] } = useQuery(projectsQuery())
	const [newSince] = useState(thread.seenAt)
	const details = useDetailsPanel()
	const { thread: selected } = Route.useSearch()
	const navigate = Route.useNavigate()
	const openThreadIn = useOpenThread()
	const [listOpen, setListOpen] = useState(false)
	const members = [room]
	const shown = conversationShownIn(null)
	const working = members.filter((key) =>
		isWorkingIn(crewRoom.statuses[key], shown)
	)
	const runs = useRunParts(thread.messages, members, shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const myAuthor = adminAuthor(me.uid)
	const streamed = useStreamingLength(room)
	const rows = threadsInRoom(room, thread, myAuthor)
	const threads = new Map(rows.map((row) => [row.root.id, row]))
	const selectedRow = selected ? threads.get(selected) : undefined
	const tabRows = useTabRows(rows, selected ?? null)
	const threadsUnread = rows.filter((row) => row.unread > 0).length
	const openCount = rows.filter((row) => !row.closedAt).length
	// The details panel stays open under a thread or the thread list, hidden.
	const detailsShown = details.open && !selected && !listOpen
	useEffect(() => {
		if (selected) showTab(selected)
	}, [selected])

	const tabs: Array<TabItem> = [
		{
			key: 'general',
			title: 'General',
			favicon: <AgentAvatar agent={room} size="xs" />,
			selected: !selected,
			// While a thread is beside it, General alone fills the page.
			onSelect: () => setListOpen(false),
		},
		...tabRows.map((row) => ({
			key: row.root.id,
			thread: row.root.id,
			title: threadTitle(row.root),
			favicon: row.project ? (
				<ProjectAvatar
					project={{
						key: row.project,
						name: projectName(projects, row.project),
					}}
					size="xs"
				/>
			) : (
				<MessageSquare className="text-chrome-muted" />
			),
			selected: row.root.id === selected,
			dot: row.waiting
				? ('waiting' as const)
				: row.unread
					? ('unread' as const)
					: null,
			onDismiss: () => {
				hideTab(row.root.id)
				if (row.root.id === selected) openThreadIn(room, null)
			},
		})),
		...(selected === NEW_THREAD
			? [
					{
						key: NEW_THREAD,
						thread: NEW_THREAD,
						title: 'New thread',
						favicon: <MessageSquarePlus className="text-muted-foreground" />,
						selected: true,
						onDismiss: () => openThreadIn(room, null),
					},
				]
			: []),
	]

	return (
		<div className="flex h-full min-h-0 flex-col bg-neutral-50">
			<TabStrip
				label={roomNames[room]}
				tabs={tabs}
				newTab={`Start a thread with ${displayName(room)}`}
				actions={
					<>
						<StripButton
							label="Threads in this room"
							testId="threads-button"
							pressed={listOpen && !selected}
							onClick={() => {
								if (selected) openThreadIn(room, null)
								setListOpen(!listOpen || !!selected)
							}}
						>
							<MessagesSquare />
							{openCount > 0 && (
								<span
									className={cn(
										'text-meta',
										threadsUnread && 'text-chrome-accent font-semibold'
									)}
									data-testid="threads-count"
								>
									{threadsUnread || openCount}
								</span>
							)}
						</StripButton>
						<StripButton
							label="Details"
							testId="details-button"
							pressed={detailsShown}
							onClick={() => {
								if (detailsShown) return details.toggle()
								setListOpen(false)
								if (selected) openThreadIn(room, null)
								if (!details.open) details.toggle()
							}}
						>
							<Info />
						</StripButton>
					</>
				}
			/>
			<div className="flex min-h-0 flex-1">
				<section
					aria-label="General"
					className={cn(
						'@container flex min-w-0 flex-1 basis-0 flex-col',
						selected && 'max-md:hidden'
					)}
				>
					<MessageScroller
						dependency={
							thread.messages.length + working.length + liveSteps + streamed
						}
					>
						{thread.messages.length ? (
							<RoomTimeline
								messages={thread.messages}
								replies={thread.replies}
								myAuthor={myAuthor}
								newSince={newSince}
								runs={runs}
								messageExtra={(message) => {
									const row = threads.get(message.id)
									if (row) return <ThreadFooter row={row} />
									return message.thread || message.receipt ? null : (
										<StartThreadButton room={room} message={message} />
									)
								}}
							/>
						) : (
							<EmptyThread room={room} />
						)}
						<WorkingMarker agents={working} />
						<LiveRuns runs={runs.live} />
						<StreamingReply agent={room} />
					</MessageScroller>
					<RoomThreadCompose
						room={room}
						myAuthor={myAuthor}
						focusWhen={!selected}
					/>
				</section>
				{selected ? (
					<section
						aria-label="Thread"
						data-testid="crew-dm-thread"
						data-key={selected}
						className="bg-card flex min-w-0 flex-1 basis-0 flex-col md:border-s"
					>
						{selected === NEW_THREAD ? (
							<NewThreadPane
								room={room}
								onStarted={(root) =>
									void navigate({
										search: (prev) => ({ ...prev, thread: root }),
										replace: true,
									})
								}
							/>
						) : selectedRow ? (
							<>
								<ThreadAddressBar row={selectedRow} menu={false} />
								<ThreadBody
									key={selected}
									room={room}
									root={selected}
									myAuthor={myAuthor}
								/>
							</>
						) : (
							<p className="text-muted-foreground m-auto p-6 text-sm">
								This thread is not in {displayName(room)}&apos;s room.
							</p>
						)}
					</section>
				) : listOpen ? (
					<SidePanelSlot>
						<RoomThreadList
							rows={rows}
							selected={selected}
							onClose={() => setListOpen(false)}
						/>
					</SidePanelSlot>
				) : (
					details.open && (
						<SidePanelSlot>
							<DetailsPanel room={room} onClose={details.close} />
						</SidePanelSlot>
					)
				)}
			</div>
		</div>
	)
}

function EmptyThread({ room }: { room: RoomKey }) {
	return (
		<div className="mx-auto max-w-md space-y-3 px-4 pt-[15dvh] text-center">
			<div className="flex justify-center">
				<AgentAvatar agent={room} size="lg" />
			</div>
			<h2 className="text-xl font-semibold">{roomNames[room]}</h2>
			<p className="text-muted-foreground text-sm">
				{crew[room].active
					? `${displayName(room)} answers what you write here. Anything that needs you from them arrives here as a card.`
					: `${displayName(room)} has not started yet. What you write here waits until they do.`}
			</p>
		</div>
	)
}
