import { useState, type ReactNode } from 'react'
import {
	ChevronDown,
	Layers,
	MessageCircle,
	Reply,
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
	type CrewKey,
	type RoutingType,
	type SharedPlaceType,
} from '../../../shared/crew'
import { usePostToRoom, type DraftImage } from '@/lib/crew'
import { useComposer } from './composer'
import { RoutingMenu, routingNote } from './routing-menu'
import { StartMeeting } from './meeting-banner'

const routingIcons = {
	route: Send,
	reply: Reply,
	everyone: Users,
	room: MessageCircle,
	stack: Layers,
} satisfies Record<RoutingType['kind'], unknown>

// A shared room's compose bar, or a thread's there, with CLEF's chip. While
// the admin types, the chip shows only what is certain: "..." stacks and an
// @mention routes. Otherwise CLEF decides when the message is sent, unless
// the admin picks a place from the chip first.
export function RoutedCompose({
	draftKey,
	send,
	lastSpeaker,
	focusWhen,
	placeholder,
	inputTestId,
	sendTestId,
	whileEmpty,
}: {
	draftKey: string
	send: (
		body: string,
		images: Array<DraftImage>,
		routing: RoutingType | null
	) => Promise<unknown>
	lastSpeaker: CrewKey | null
	focusWhen: boolean
	placeholder: string
	inputTestId: string
	sendTestId: string
	whileEmpty?: ReactNode
}) {
	// The admin's own choice from the chip, which CLEF learns from.
	const [override, setOverride] = useState<RoutingType | null>(null)
	const composer = useComposer(draftKey, (body, images) => {
		const chosen = override && !locked ? override : null
		setOverride(null)
		return send(body, images, chosen)
	})

	const text = composer.draft.trim()
	const rule = text ? fixedRouting(text) : null
	// "..." always stacks; the chip cannot change that.
	const locked = rule?.kind === 'stack'
	const routing = locked ? rule : (override ?? rule)
	const Icon = routing ? routingIcons[routing.kind] : null

	return (
		<div className="mx-auto w-full max-w-3xl space-y-1.5 px-4 pt-2 pb-4 md:px-7">
			{!text && whileEmpty}
			{text && (
				<RoutingMenu
					label="Where should this go?"
					onChoose={setOverride}
					lastSpeaker={lastSpeaker}
					disabled={locked}
					testId="crew-clef-chip"
					className={cn(
						'bg-primary-100 text-primary-800 hover:bg-primary-200 text-meta inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium',
						locked && 'cursor-default'
					)}
				>
					{routing && Icon ? (
						<>
							<Icon className="size-3" />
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
				focusWhen={focusWhen}
				placeholder={placeholder}
				inputTestId={inputTestId}
				sendTestId={sendTestId}
			/>
		</div>
	)
}

export function RoomCompose({
	place,
	myAuthor,
	lastSpeaker,
	focusWhen,
}: {
	place: SharedPlaceType
	myAuthor: string
	lastSpeaker: CrewKey | null
	focusWhen: boolean
}) {
	const post = usePostToRoom(place, myAuthor)
	return (
		<RoutedCompose
			draftKey={place}
			send={(body, images, routing) =>
				post.mutateAsync({ body, images, routing })
			}
			lastSpeaker={lastSpeaker}
			focusWhen={focusWhen}
			placeholder="Message the crew, or @ someone"
			inputTestId="crew-compose-input"
			sendTestId="crew-compose-send"
			whileEmpty={place === READY_ROOM && <StartMeeting />}
		/>
	)
}
