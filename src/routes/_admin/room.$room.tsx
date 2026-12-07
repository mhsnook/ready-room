import { useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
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
import { threadsIn } from '@/lib/open-threads'
import { validateThreadSearch } from '@/lib/room-tabs'
import {
	NewThreadPane,
	StartThreadButton,
	ThreadFooter,
} from '@/components/crew/dm-thread'
import { AgentAvatar, WorkingMarker } from '@/components/crew/crew-parts'
import { LiveRuns, useRunParts } from '@/components/crew/run-steps'
import { RoomThreadCompose } from '@/components/crew/room-thread-compose'
import { DetailsPanel } from '@/components/crew/details-panel'
import { RoomTimeline } from '@/components/crew/room-timeline'
import { TabbedRoom } from '@/components/crew/tabbed-room'
import {
	StreamingReply,
	useStreamingLength,
} from '@/components/crew/streaming-reply'

export const Route = createFileRoute('/_admin/room/$room')({
	validateSearch: validateThreadSearch,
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
	const { thread: selected } = Route.useSearch()
	const members = [room]
	const myAuthor = adminAuthor(me.uid)
	const rows = threadsIn(placeOf(room), threadList, myAuthor)
	const threads = new Map(rows.map((row) => [row.root.id, row]))
	const shown = conversationShownIn(null, [...threads.keys()])
	const working = members.filter((key) =>
		isWorkingIn(crewRoom.statuses[key], shown)
	)
	const runs = useRunParts(timeline.messages, members, shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const streamed = useStreamingLength(room, placeOf(room))

	return (
		<TabbedRoom
			place={placeOf(room)}
			label={roomNames[room]}
			favicon={<AgentAvatar agent={room} size="xs" />}
			rows={rows}
			selected={selected}
			myAuthor={myAuthor}
			newThread={{
				label: `Start a thread with ${displayName(room)}`,
				pane: <NewThreadPane room={room} />,
			}}
			details={(onClose) => <DetailsPanel room={room} onClose={onClose} />}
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
		</TabbedRoom>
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
