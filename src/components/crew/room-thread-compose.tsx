import { useState } from 'react'
import { MessageSquarePlus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ComposeBar } from '@/components/ui/compose-bar'
import { toastError } from '@/components/ui/sonner'
import { displayName, placeOf, type RoomKey } from '../../../shared/crew'
import { COACH } from '../../../shared/weekly-plan'
import { StartMeeting } from './meeting-banner'
import { usePostToThread, useStartThread } from '@/lib/crew'
import { useOpenThread } from './dm-thread'
import { VoiceControls } from './voice-controls'
import { AttachImageButton, DraftImageStrip, useDraftImages } from './images'

// The officer who runs the room answers unless the message names someone
// who works there with them.
export function RoomThreadCompose({
	room,
	myAuthor,
}: {
	room: RoomKey
	myAuthor: string
}) {
	const [draft, setDraft] = useState('')
	// The next message starts a thread instead of going in the room.
	const [threadMode, setThreadMode] = useState(false)
	const post = usePostToThread(room, myAuthor)
	const startThread = useStartThread()
	const openThread = useOpenThread()
	const draftImages = useDraftImages()
	// The box clears at once; a refused message comes back into it, unless
	// the admin has started the next one.
	const send = (body: string) => {
		const images = draftImages.take()
		setDraft('')
		const onError = (error: Error) => {
			toastError(error.message)
			setDraft((current) => current || body)
			draftImages.restore(images)
		}
		if (threadMode) {
			startThread.mutate(
				{
					place: placeOf(room),
					agent: room,
					start: { from: 'compose' },
					body,
					images,
				},
				{
					onSuccess: (thread) => {
						setThreadMode(false)
						openThread(room, thread.root.id)
					},
					onError,
				}
			)
			return
		}
		post.mutate({ body, images }, { onError })
	}
	return (
		<div className="mx-auto w-full max-w-3xl space-y-2 px-4 pt-2 pb-4 md:px-7">
			{room === COACH && !draft.trim() && <StartMeeting />}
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
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label="Start a thread"
							aria-pressed={threadMode}
							title="Start a thread"
							data-testid="room-compose-thread"
							className={cn(threadMode && 'bg-primary-100 text-primary-700')}
							onClick={() => setThreadMode((on) => !on)}
						>
							<MessageSquarePlus />
						</Button>
					</>
				}
				placeholder={
					threadMode
						? `Start a thread with ${displayName(room)}`
						: `Message ${displayName(room)}`
				}
				inputTestId="room-compose-input"
				sendTestId="room-compose-send"
			/>
		</div>
	)
}
