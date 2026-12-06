import { useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Info, MessagesSquare } from 'lucide-react'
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
	threadUnread,
	workspaceQuery,
} from '@/lib/crew'
import {
	StartThreadButton,
	ThreadFooter,
	ThreadList,
	ThreadPanel,
	useOpenThread,
} from '@/components/crew/dm-thread'
import { AgentAvatar, WorkingMarker } from '@/components/crew/crew-parts'
import { LiveRuns, useRunParts } from '@/components/crew/run-steps'
import { AddressBar, AddressBarButton } from '@/components/crew/address-bar'
import { SidePanelSlot } from '@/components/crew/side-panel'
import { RoomThreadCompose } from '@/components/crew/room-thread-compose'
import { DetailsPanel, useDetailsPanel } from '@/components/crew/details-panel'
import { RoomTimeline } from '@/components/crew/room-timeline'
import {
	StreamingReply,
	useStreamingLength,
} from '@/components/crew/streaming-reply'

export const Route = createFileRoute('/_admin/room/$room')({
	// A thread in the room, by its first message, shown beside the timeline.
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

// One subject's room: a thread with the officer who runs it, and anyone who
// works there with them, where everything that needs the admin arrives as a
// card.
function SubjectRoom({ room }: { room: RoomKey }) {
	const { me } = Route.useRouteContext()
	const { data: thread } = useSuspenseQuery(threadQuery(room))
	const { data: crewRoom } = useSuspenseQuery(roomQuery())
	const [newSince] = useState(thread.seenAt)
	const details = useDetailsPanel()
	const { thread: openThread } = Route.useSearch()
	const openThreadIn = useOpenThread()
	const [listOpen, setListOpen] = useState(false)
	const members = [room]
	const shown = conversationShownIn(
		null,
		thread.threads.map((one) => one.root.id)
	)
	const working = members.filter((key) =>
		isWorkingIn(crewRoom.statuses[key], shown)
	)
	const runs = useRunParts(thread.messages, members, shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const myAuthor = adminAuthor(me.uid)
	const streamed = useStreamingLength(room)
	const threads = new Map(thread.threads.map((one) => [one.root.id, one]))
	const threadsUnread = thread.threads.reduce(
		(sum, one) =>
			sum + threadUnread(one, thread.replies[one.root.id] ?? [], myAuthor),
		0
	)
	const openCount = thread.threads.filter((one) => !one.closedAt).length
	// The details panel stays open under a thread or the thread list, hidden.
	const detailsShown = details.open && !openThread && !listOpen

	return (
		<div className="flex h-full min-h-0 flex-col bg-neutral-50">
			<AddressBar
				icon={<AgentAvatar agent={room} size="sm" />}
				title={roomNames[room]}
				about={crew[room].title}
			>
				<AddressBarButton
					label="Threads"
					testId="threads-button"
					pressed={listOpen && !openThread}
					onClick={() => {
						if (openThread) openThreadIn(room, null)
						setListOpen(!listOpen || !!openThread)
					}}
				>
					<MessagesSquare />
					{openCount > 0 && (
						<span
							className={
								threadsUnread
									? 'text-primary-700 text-meta font-semibold'
									: 'text-muted-foreground text-meta'
							}
							data-testid="threads-count"
						>
							{threadsUnread || openCount}
						</span>
					)}
				</AddressBarButton>
				<AddressBarButton
					label="Details"
					testId="details-button"
					pressed={detailsShown}
					onClick={() => {
						if (detailsShown) return details.toggle()
						setListOpen(false)
						if (openThread) openThreadIn(room, null)
						if (!details.open) details.toggle()
					}}
				>
					<Info />
				</AddressBarButton>
			</AddressBar>
			<div className="flex min-h-0 flex-1">
				<section className="@container flex min-w-0 flex-1 flex-col">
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
									const one = threads.get(message.id)
									if (one) {
										return (
											<ThreadFooter
												thread={one}
												replies={thread.replies[message.id] ?? []}
												myAuthor={myAuthor}
											/>
										)
									}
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
					<RoomThreadCompose room={room} myAuthor={myAuthor} />
				</section>
				{openThread ? (
					<SidePanelSlot>
						<ThreadPanel
							key={openThread}
							room={room}
							root={openThread}
							myAuthor={myAuthor}
							onClose={() => openThreadIn(room, null)}
						/>
					</SidePanelSlot>
				) : listOpen ? (
					<SidePanelSlot>
						<ThreadList
							room={room}
							myAuthor={myAuthor}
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
