import { Bubble } from '@/components/ui/bubble'
import {
	Message,
	MessageAvatar,
	MessageContent,
	MessageHeader,
} from '@/components/ui/message'
import {
	displayName,
	type CrewKey,
	type MessagePlaceType,
} from '../../../shared/crew'
import { useLiveReplies, useLiveReply } from '@/lib/crew'
import { AgentAvatar, CrewText } from './crew-parts'

// The agent's reply as it streams, under the timeline. The saved message
// takes its place when the reply ends.
export function StreamingReply({
	agent,
	place,
}: {
	agent: CrewKey
	// Where the reply will be saved: a room's timeline or a thread's.
	place: MessagePlaceType
}) {
	const live = useLiveReply(agent, place)
	if (!live) return null
	return (
		<div className="mx-auto max-w-3xl px-4 pb-4 md:px-7">
			<Message align="start" data-testid="crew-streaming-reply">
				<MessageAvatar>
					<AgentAvatar agent={agent} />
				</MessageAvatar>
				<MessageContent>
					<MessageHeader>
						<span className="text-foreground text-sm font-semibold">
							{displayName(agent)}
						</span>
					</MessageHeader>
					<Bubble
						variant="plain"
						align="start"
						className="max-w-full min-w-0 whitespace-normal"
					>
						<CrewText text={live.text} />
					</Bubble>
				</MessageContent>
			</Message>
		</div>
	)
}

// The live replies' length, for the scroller to follow them.
export const useStreamingLength = (
	agents: ReadonlyArray<CrewKey>,
	place: MessagePlaceType
) =>
	useLiveReplies(agents, place).reduce((sum, live) => sum + live.text.length, 0)
