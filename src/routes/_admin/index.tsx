import { createFileRoute } from '@tanstack/react-router'
import { READY_ROOM } from '../../../shared/crew'
import { markSeen } from '@/lib/crew'
import { validateThreadSearch } from '@/lib/room-tabs'
import { sharedRoomLoader } from '@/lib/shared-room'
import { SharedRoom } from '@/components/crew/shared-room'

export const Route = createFileRoute('/_admin/')({
	validateSearch: validateThreadSearch,
	loader: ({ context }) => sharedRoomLoader(context.queryClient, READY_ROOM),
	// Marks the room read on arrival and again on leaving, so messages that
	// arrive while the admin is here do not count as unread afterwards.
	onEnter: ({ context }) =>
		void markSeen(context.queryClient, READY_ROOM, false),
	onLeave: ({ context }) =>
		void markSeen(context.queryClient, READY_ROOM, true),
	component: ReadyRoomPage,
})

function ReadyRoomPage() {
	const { me } = Route.useRouteContext()
	const { thread } = Route.useSearch()
	return (
		<SharedRoom
			place={READY_ROOM}
			project={null}
			name="Ready Room"
			about="Everything at once: what to work on, across every project."
			uid={me.uid}
			selected={thread}
		/>
	)
}
