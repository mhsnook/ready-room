import { ComposeBar } from '@/components/ui/compose-bar'
import { displayName, placeOf, type RoomKey } from '../../../shared/crew'
import { COACH } from '../../../shared/weekly-plan'
import { StartMeeting } from './meeting-banner'
import { usePostToThread } from '@/lib/crew'
import { useComposer } from './composer'

// The officer who runs the room answers unless the message names someone
// who works there with them.
export function RoomThreadCompose({
	room,
	myAuthor,
	focusWhen,
}: {
	room: RoomKey
	myAuthor: string
	focusWhen: boolean
}) {
	const post = usePostToThread(room, myAuthor)
	const composer = useComposer(placeOf(room))
	const send = (body: string) => {
		const { images, onError } = composer.take(body)
		post.mutate({ body, images }, { onError })
	}
	return (
		<div className="mx-auto w-full max-w-3xl space-y-2 px-4 pt-2 pb-4 md:px-7">
			{room === COACH && !composer.draft.trim() && <StartMeeting />}
			<ComposeBar
				{...composer.barProps}
				onSend={send}
				startSlot={composer.tools}
				focusWhen={focusWhen}
				placeholder={`Message ${displayName(room)}`}
				inputTestId="room-compose-input"
				sendTestId="room-compose-send"
			/>
		</div>
	)
}
