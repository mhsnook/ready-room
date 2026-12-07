import { useQuery } from '@tanstack/react-query'
import { useMatchRoute } from '@tanstack/react-router'
import { CalendarClock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toastError } from '@/components/ui/sonner'
import { displayName, meetingDue, READY_ROOM } from '../../../shared/crew'
import { COACH } from '../../../shared/weekly-plan'
import { commandQuery, roomQuery, useStartMeeting } from '@/lib/crew'
import { dayLabel } from '@/lib/format'
import { useOpenThread } from './dm-thread'

// The weekly meeting's standing invitation. It shows from the moment the
// weekly brief lands until the meeting closes, wherever the admin is but the
// Ready Room and the first officer's room, which have the button itself.
// The meeting happens in a thread in the Ready Room.
export function MeetingBanner() {
	const { data: room } = useQuery(roomQuery())
	const { data: command } = useQuery(commandQuery())
	const matchRoute = useMatchRoute()
	const hasButton =
		!!matchRoute({ to: '/' }) ||
		!!matchRoute({ to: '/room/$room', params: { room: COACH } })
	if (hasButton || !room?.weekly.briefAt || !meetingDue(room.weekly)) {
		return null
	}
	const firstOfficer = displayName(COACH)
	return (
		<aside
			aria-label="Weekly meeting"
			data-testid="crew-meeting-banner"
			className="bg-primary-100 text-primary-900 flex flex-wrap items-center gap-3 px-4 py-2 text-sm"
		>
			<CalendarClock className="size-4 shrink-0" />
			<span className="me-auto">
				{command?.meetingStartedAt
					? `Your weekly meeting with ${firstOfficer} is under way.`
					: `${firstOfficer}’s brief is ready (${dayLabel(room.weekly.briefAt)}), and your weekly meeting hasn’t happened yet.`}
			</span>
			<StartMeeting />
		</aside>
	)
}

// While the weekly meeting is due: one tap starts it, as a thread in the
// Ready Room, and opens it; while that thread is open, it opens
// it again. A meeting under way with no open thread, such as one held in
// the room itself, can still move to a new thread.
export function StartMeeting() {
	const { data: room } = useQuery(roomQuery())
	const { data: command } = useQuery(commandQuery())
	const start = useStartMeeting()
	const open = useOpenThread()
	if (!room || !command || !meetingDue(room.weekly)) return null
	if (command.meetingThread) {
		const thread = command.meetingThread
		return (
			<Button
				size="sm"
				variant="soft"
				data-testid="crew-go-to-meeting"
				onClick={() => open(READY_ROOM, thread)}
			>
				Back to the weekly meeting
			</Button>
		)
	}
	return (
		<Button
			size="sm"
			variant="soft"
			disabled={start.isPending}
			data-testid="room-start-meeting"
			onClick={() =>
				void start.mutateAsync().then(
					(thread) => open(READY_ROOM, thread.root.id),
					(error: Error) => toastError(error.message)
				)
			}
		>
			Start the weekly meeting
		</Button>
	)
}
