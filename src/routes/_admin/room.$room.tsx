import { useEffect, useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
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
	agentRoomQuery,
	threadsQuery,
	workspaceQuery,
} from '@/lib/crew'
import { threadCounts, threadsInRoom, threadTitle } from '@/lib/open-threads'
import {
	hideTab,
	NEW_THREAD,
	showTab,
	useTabRows,
	withThread,
} from '@/lib/room-tabs'
import {
	NewThreadPane,
	StartThreadButton,
	ThreadBody,
	ThreadFooter,
	useOpenThread,
} from '@/components/crew/dm-thread'
import {
	ProjectFavicon,
	RoomThreadList,
	ThreadAddressBar,
} from '@/components/crew/open-threads'
import { AgentAvatar, WorkingMarker } from '@/components/crew/crew-parts'
import { CountPills } from '@/components/crew/crew-sidebar'
import { AddressBarButton } from '@/components/crew/address-bar'
import { LiveRuns, useRunParts } from '@/components/crew/run-steps'
import { TabStrip, type TabItem } from '@/components/crew/tab-strip'
import { SidePanelSlot, useSidePanel } from '@/components/crew/side-panel'
import { RoomThreadCompose } from '@/components/crew/room-thread-compose'
import { DetailsPanel } from '@/components/crew/details-panel'
import { ThreadDetailsPanel } from '@/components/crew/thread-details'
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
			context.queryClient.ensureQueryData(agentRoomQuery(params.room)),
			context.queryClient.ensureQueryData(threadsQuery()),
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
	const { data: timeline } = useSuspenseQuery(agentRoomQuery(room))
	const { data: threadList } = useSuspenseQuery(threadsQuery())
	const { data: crewRoom } = useSuspenseQuery(roomQuery())
	const [newSince] = useState(timeline.seenAt)
	// Beside whichever tab is open: the room's threads, or that tab's
	// details.
	const [panel, setPanel] = useSidePanel<'details' | 'threads'>('details')
	const { thread: selected } = Route.useSearch()
	const openThreadIn = useOpenThread()
	const members = [room]
	const myAuthor = adminAuthor(me.uid)
	const rows = threadsInRoom(room, threadList, myAuthor)
	const shown = conversationShownIn(
		null,
		rows.map((row) => row.root.id)
	)
	const working = members.filter((key) =>
		isWorkingIn(crewRoom.statuses[key], shown)
	)
	const runs = useRunParts(timeline.messages, members, shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const streamed = useStreamingLength(room, placeOf(room))
	const threads = new Map(rows.map((row) => [row.root.id, row]))
	const selectedRow = selected ? threads.get(selected) : undefined
	const tabRows = useTabRows(rows, selected ?? null)
	const counts = threadCounts(rows)
	useEffect(() => {
		if (selected && selected !== NEW_THREAD) showTab(selected)
	}, [selected])

	const togglePanel = (which: 'details' | 'threads') =>
		setPanel(panel === which ? null : which)

	const tabs: Array<TabItem> = [
		{
			key: 'general',
			search: withThread(null),
			title: 'General',
			favicon: <AgentAvatar agent={room} size="xs" />,
			selected: !selected,
		},
		...tabRows.map(
			(row): TabItem => ({
				key: row.root.id,
				search: withThread(row.root.id),
				title: threadTitle(row.root),
				favicon: row.project ? (
					<ProjectFavicon project={row.project} />
				) : (
					<MessageSquare className="text-chrome-muted" />
				),
				selected: row.root.id === selected,
				dot: row.waiting ? 'waiting' : row.unread ? 'unread' : null,
				onDismiss: () => {
					hideTab(row)
					if (row.root.id === selected) openThreadIn(room, null)
				},
			})
		),
		...(selected === NEW_THREAD
			? [
					{
						key: NEW_THREAD,
						search: withThread(NEW_THREAD),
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
				newTab={{
					label: `Start a thread with ${displayName(room)}`,
					search: withThread(NEW_THREAD),
				}}
				actions={
					<>
						<AddressBarButton
							label="Threads in this room"
							testId="threads-button"
							pressed={panel === 'threads'}
							className={stripButton}
							onClick={() => togglePanel('threads')}
						>
							<MessagesSquare />
							<CountPills
								unread={counts.unread}
								open={counts.open}
								testId="threads"
							/>
						</AddressBarButton>
						<AddressBarButton
							label="Details"
							testId="details-button"
							pressed={panel === 'details'}
							className={stripButton}
							onClick={() => togglePanel('details')}
						>
							<Info />
						</AddressBarButton>
					</>
				}
			/>
			<div className="flex min-h-0 flex-1">
				<section
					aria-label="General"
					// Kept while a thread is open, so General keeps its place.
					className={cn(
						'@container flex min-w-0 flex-1 flex-col',
						selected && 'hidden'
					)}
				>
					<MessageScroller
						dependency={
							timeline.messages.length + working.length + liveSteps + streamed
						}
					>
						{timeline.messages.length ? (
							<RoomTimeline
								messages={timeline.messages}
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
						<StreamingReply agent={room} place={placeOf(room)} />
					</MessageScroller>
					<RoomThreadCompose
						room={room}
						myAuthor={myAuthor}
						focusWhen={!selected}
					/>
				</section>
				{selected && (
					<section
						aria-label="Thread"
						data-testid="crew-dm-thread"
						data-key={selected}
						className="flex min-w-0 flex-1 flex-col"
					>
						{selected === NEW_THREAD ? (
							<NewThreadPane
								room={room}
								onStarted={(root) => openThreadIn(room, root, true)}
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
				)}
				{panel === 'threads' ? (
					<SidePanelSlot>
						<RoomThreadList
							rows={rows}
							selected={selected}
							onClose={() => setPanel(null)}
						/>
					</SidePanelSlot>
				) : panel === 'details' && !selected ? (
					<SidePanelSlot>
						<DetailsPanel room={room} onClose={() => setPanel(null)} />
					</SidePanelSlot>
				) : (
					panel === 'details' &&
					selectedRow && (
						<SidePanelSlot>
							<ThreadDetailsPanel
								key={selectedRow.root.id}
								row={selectedRow}
								onClose={() => setPanel(null)}
							/>
						</SidePanelSlot>
					)
				)}
			</div>
		</div>
	)
}

const stripButton =
	'text-chrome-foreground hover:bg-chrome-active hover:text-chrome-foreground aria-pressed:bg-chrome-active aria-pressed:text-chrome-accent'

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
