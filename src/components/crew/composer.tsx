import { toastError } from '@/components/ui/sonner'
import type { DraftImage } from '@/lib/crew'
import { useDraft } from '@/lib/drafts'
import { VoiceControls } from './voice-controls'
import { AttachImageButton, DraftImageStrip, useDraftImages } from './images'

// A compose bar's draft, kept per `draftKey`, and its images. Sending clears
// the box at once and hands the text and images to `post`; if it rejects,
// the text comes back into the box with the error, unless the admin has
// started the next one. The draft outlives the bar, so that still works
// after the admin switches tabs mid-send; the images go with the bar.
// `post` returns a promise rather than taking mutate's callbacks, which do
// not run once the bar has unmounted.
export function useComposer(
	draftKey: string,
	post: (body: string, images: Array<DraftImage>) => Promise<unknown>
) {
	const [draft, setDraft] = useDraft(draftKey)
	const draftImages = useDraftImages()
	const onSend = (body: string) => {
		const images = draftImages.take()
		setDraft('')
		void post(body, images).catch((error: Error) => {
			toastError(error.message)
			setDraft((current) => current || body)
			draftImages.restore(images)
		})
	}
	const barProps = {
		value: draft,
		onSend,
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
	return { draft, barProps }
}
