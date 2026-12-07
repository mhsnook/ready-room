import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Hash } from 'lucide-react'
import { MessageScroller } from '@/components/ui/message-scroller'
import {
	adminAuthor,
	READY_ROOM,
	crewKeys,
	type ProjectType,
	type SharedPlaceType,
} from '../../../shared/crew'
import {
	conversationShownIn,
	isWorkingIn,
	roomQuery,
	threadsQuery,
} from '@/lib/crew'
import { CREW } from '@/lib/documents'
import { threadsIn } from '@/lib/open-threads'
import { AgentAvatar, ProjectFavicon, WorkingMarker } from './crew-parts'
import { LiveRuns, useRunParts } from './run-steps'
import { DetailsPanel } from './details-panel'
import { RoomCompose } from './room-compose'
import { RoomTimeline } from './room-timeline'
import { TabbedRoom } from './tabbed-room'
import { TakeToThreadMenu, ThreadFooter } from './dm-thread'

// A room the whole crew reads: the Ready Room, or one project's room, with
// the admin's threads in it as tabs.
export function SharedRoom({
	place,
	project,
	name,
	about,
	uid,
	selected,
}: {
	place: SharedPlaceType
	// Null in the Ready Room.
	project: ProjectType | null
	name: string
	// The empty room's text.
	about: string
	uid: string
	// The selected tab's thread; without it, General.
	selected: string | undefined
}) {
	const { data: room } = useSuspenseQuery(roomQuery(place))
	const { data: threadList } = useSuspenseQuery(threadsQuery())
	// Captured once, so the "New since" line stays put while the admin reads.
	const [newSince] = useState(room.seenAt)
	const shown = conversationShownIn(place)
	const working = crewKeys.filter((key) =>
		isWorkingIn(room.statuses[key], shown)
	)
	const runs = useRunParts(room.messages, crewKeys, shown)
	const liveSteps = runs.live.reduce((sum, run) => sum + run.steps.length, 0)
	const myAuthor = adminAuthor(uid)
	const rows = threadsIn(place, threadList, myAuthor)
	const threads = new Map(rows.map((row) => [row.root.id, row]))

	return (
		<TabbedRoom
			place={place}
			label={name}
			favicon={project ? <ProjectFavicon project={project.key} /> : <Hash />}
			rows={rows}
			selected={selected}
			myAuthor={myAuthor}
			details={
				place === READY_ROOM || project
					? (onClose) => (
							<DetailsPanel room={CREW} project={project} onClose={onClose} />
						)
					: undefined
			}
		>
			<MessageScroller
				dependency={room.messages.length + working.length + liveSteps}
			>
				{room.messages.length ? (
					<RoomTimeline
						messages={room.messages}
						myAuthor={myAuthor}
						newSince={newSince}
						runs={runs}
						messageExtra={(message) => {
							const row = threads.get(message.id)
							if (row) return <ThreadFooter row={row} />
							return message.thread || message.receipt ? null : (
								<TakeToThreadMenu place={place} message={message} />
							)
						}}
					/>
				) : (
					<div
						className="mx-auto max-w-md space-y-3 px-4 pt-[15dvh] text-center"
						data-testid="shared-room-empty"
					>
						<div className="flex justify-center gap-1">
							{crewKeys.map((key) => (
								<AgentAvatar key={key} agent={key} size="sm" />
							))}
						</div>
						<h2 className="text-xl font-semibold">{name}</h2>
						<p className="text-muted-foreground text-sm">
							{about} The whole crew reads this room. Write @ and a name to ask
							someone. A message that ends in “...” waits for your next one.
						</p>
					</div>
				)}
				<WorkingMarker agents={working} />
				<LiveRuns runs={runs.live} />
			</MessageScroller>
			<RoomCompose place={place} myAuthor={myAuthor} focusWhen={!selected} />
		</TabbedRoom>
	)
}
