import { useState } from 'react'
import {
	ChevronDown,
	Layers,
	MessageCircle,
	Send,
	Sparkles,
	Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ComposeBar } from '@/components/ui/compose-bar'
import {
	fixedRouting,
	mentionsEveryone,
	READY_ROOM,
	type RoutingType,
	type SharedPlaceType,
} from '../../../shared/crew'
import { usePostToRoom } from '@/lib/crew'
import { useComposer } from './composer'
import { RoutingMenu, routingNote } from './routing-menu'
import { StartMeeting } from './meeting-banner'

// While the admin types, the chip shows only what is certain: "..." stacks
// and an @mention routes. Otherwise CLEF decides when the message is sent,
// unless the admin picks a place from the chip first.
export function RoomCompose({
	place,
	myAuthor,
}: {
	place: SharedPlaceType
	myAuthor: string
}) {
	// The admin's own choice from the chip, which CLEF learns from.
	const [override, setOverride] = useState<RoutingType | null>(null)
	const post = usePostToRoom(place, myAuthor)
	const composer = useComposer(place)

	const text = composer.draft.trim()
	const rule = text ? fixedRouting(text) : null
	// "..." always stacks; the chip cannot change that.
	const locked = rule?.kind === 'stack'
	const routing = locked ? rule : (override ?? rule)

	const send = (body: string) => {
		const chosen = override && !locked ? override : null
		const { images, onError } = composer.take(body)
		setOverride(null)
		post.mutate({ body, images, routing: chosen }, { onError })
	}

	return (
		<div className="mx-auto w-full max-w-3xl space-y-1.5 px-4 pt-2 pb-4 md:px-7">
			{place === READY_ROOM && !text && <StartMeeting />}
			{text && (
				<RoutingMenu
					label="Where should this go?"
					onChoose={setOverride}
					disabled={locked}
					testId="crew-clef-chip"
					className={cn(
						'bg-primary-100 text-primary-800 hover:bg-primary-200 text-meta inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium',
						locked && 'cursor-default'
					)}
				>
					{routing ? (
						<>
							{routing.kind === 'route' ? (
								<Send className="size-3" />
							) : routing.kind === 'everyone' ? (
								<Users className="size-3" />
							) : routing.kind === 'room' ? (
								<MessageCircle className="size-3" />
							) : (
								<Layers className="size-3" />
							)}
							{routingNote(routing)}
						</>
					) : mentionsEveryone(text) ? (
						<>
							<Users className="size-3" /> To everyone: CLEF picks who answers
						</>
					) : (
						<>
							<Sparkles className="size-3" /> CLEF decides when you send
						</>
					)}
					{!locked && <ChevronDown className="size-3" />}
				</RoutingMenu>
			)}
			<ComposeBar
				{...composer.barProps}
				onValueChange={(value) => {
					composer.barProps.onValueChange(value)
					if (!value.trim()) setOverride(null)
				}}
				onSend={send}
				startSlot={composer.tools}
				focusWhen
				placeholder="Message the crew, or @ someone"
				inputTestId="crew-compose-input"
				sendTestId="crew-compose-send"
			/>
		</div>
	)
}
