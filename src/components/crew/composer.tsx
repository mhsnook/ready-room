import { toastError } from '@/components/ui/sonner'
import { useDraft } from '@/lib/drafts'
import { VoiceControls } from './voice-controls'
import { AttachImageButton, DraftImageStrip, useDraftImages } from './images'

// A compose bar's draft, kept per `draftKey`, and its images. `take` clears
// the box at once and gives back what to send; a refused message comes back
// into the box through `onError`, unless the admin has started the next one.
// Pass `onError` to a promise's catch, not to `mutate`: mutate's callbacks
// do not run once the bar has unmounted, as it does when the admin switches
// tabs mid-send, and the draft is kept outside the bar for that case.
export function useComposer(draftKey: string) {
	const [draft, setDraft] = useDraft(draftKey)
	const draftImages = useDraftImages()
	const take = (body: string) => {
		const images = draftImages.take()
		setDraft('')
		const onError = (error: Error) => {
			toastError(error.message)
			setDraft((current) => current || body)
			draftImages.restore(images)
		}
		return { images, onError }
	}
	const barProps = {
		value: draft,
		onValueChange: setDraft,
		...draftImages.formProps,
		busy: draftImages.adding > 0,
		canSendEmpty: draftImages.images.length > 0,
		topSlot: (
			<DraftImageStrip
				slots={draftImages.slots}
				onRemove={draftImages.remove}
			/>
		),
		startSlot: (
			<>
				<AttachImageButton onFiles={draftImages.add} />
				<VoiceControls setDraft={setDraft} />
			</>
		),
	}
	return { draft, take, barProps }
}
