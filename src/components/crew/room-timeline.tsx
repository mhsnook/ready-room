import { Fragment, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { Bubble } from '@/components/ui/bubble'
import { toastError } from '@/components/ui/sonner'
import {
	Message,
	MessageAvatar,
	MessageContent,
	MessageFooter,
	MessageGroup,
	MessageHeader,
	MessageMarker,
} from '@/components/ui/message'
import { hasBlocks } from '../../../shared/blocks'
import { sideBySide, type SideBySideType } from '../../../shared/answers'
import {
	isSharedPlace,
	isThreadPlace,
	crewNames,
	displayName,
	GITHUB_AUTHOR,
	isAdminAuthor,
	isCrewKey,
	roomOf,
	speakerOf,
	type CrewMessageType,
} from '../../../shared/crew'
import {
	AdminAvatar,
	AgentAvatar,
	AgentAvatars,
	RoomCard,
	CardActions,
	ChangeCard,
	CrewText,
} from './crew-parts'
import { dayLabel, timeLabel, timeOrDay } from '@/lib/format'
import { GithubLines } from './github-log'
import { MessageRunParts } from './run-steps'
import { RoutingMenu, routingNote } from './routing-menu'
import { SpeakableBubble } from './voice-controls'
import { MessageImages } from './images'
import { AnswerPick } from './answer-pick'
import { FavourChip } from './favour-chip'
import { useReadOnArrival } from '@/lib/voice'
import {
	favoursByRoot,
	isNewFor,
	isPendingMessage,
	messageElementId,
	threadsQuery,
	useCorrectRouting,
} from '@/lib/crew'
import type { RunParts } from '@/lib/run-parts'

type Group = { author: string; messages: Array<CrewMessageType> }

const NO_FAVOURS: ReadonlyMap<string, unknown> = new Map()

// Consecutive messages from one author within ten minutes read as one turn.
// A favour's note (`favours`, by id) ends its turn, so what follows it reads
// as a new message, not as part of the favour. A message CLEF routed starts
// a turn, since its header says where it went.
function groupMessages(
	messages: Array<CrewMessageType>,
	favours: ReadonlyMap<string, unknown>
) {
	const groups: Array<Group> = []
	for (const message of messages) {
		const last = groups.at(-1)
		const previous = last?.messages.at(-1)
		if (
			last &&
			previous &&
			!favours.has(previous.id) &&
			!routedNote(message) &&
			last.author === message.author &&
			dayLabel(previous.at) === dayLabel(message.at) &&
			Date.parse(message.at) - Date.parse(previous.at) < 10 * 60_000
		) {
			last.messages.push(message)
		} else {
			groups.push({ author: message.author, messages: [message] })
		}
	}
	return groups
}

export function RoomTimeline({
	messages,
	myAuthor,
	newSince,
	runs,
	messageExtra,
	className,
	readAloud = true,
}: {
	messages: Array<CrewMessageType>
	// "admin:<uid>" for the admin reading the room.
	myAuthor: string
	// Draw "New since …" before the first message from someone else after this.
	newSince: string | null
	runs: RunParts
	// Drawn at the foot of each message, such as a thread's link.
	messageExtra?: (message: CrewMessageType) => ReactNode
	className?: string
	// A favour's replies are between two agents, so none is read aloud.
	readAloud?: boolean
}) {
	useReadOnArrival(
		messages.flatMap((message) => {
			if (!readAloud) return []
			const agent = speakerOf(message)
			return agent ? [{ id: message.id, text: message.body, agent }] : []
		})
	)
	const cardsByNote = new Map(
		messages.flatMap((message) =>
			message.answer?.noteId ? [[message.answer.noteId, message] as const] : []
		)
	)
	const answers = sideBySide(messages)
	const firstNew = messages.find((m) => isNewFor(m, newSince, myAuthor))?.id
	const { data: favours = NO_FAVOURS } = useQuery({
		...threadsQuery(),
		select: favoursByRoot,
	})
	const groups = groupMessages(messages, favours)
	const newSinceMarker = newSince ? (
		<MessageMarker
			className="text-primary-700 [&>span:not(:nth-child(2))]:bg-primary-300 font-semibold"
			data-testid="crew-new-since"
		>
			New since {timeOrDay(newSince)}
		</MessageMarker>
	) : null

	return (
		<div
			className={cn(
				'@container mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 md:px-7',
				className
			)}
		>
			{groups.map((group, index) => {
				const day = dayLabel(group.messages[0].at)
				const previous = groups[index - 1]?.messages.at(-1)
				const showDay = !previous || dayLabel(previous.at) !== day
				const split = group.messages.findIndex((m) => m.id === firstNew)
				return (
					<Fragment key={group.messages[0].id}>
						{showDay && <MessageMarker>{day}</MessageMarker>}
						{split > 0 ? (
							<>
								<AuthorGroup
									messages={group.messages.slice(0, split)}
									myAuthor={myAuthor}
									cardsByNote={cardsByNote}
									answers={answers}
									runs={runs}
									messageExtra={messageExtra}
									favours={favours}
								/>
								{newSinceMarker}
								<AuthorGroup
									messages={group.messages.slice(split)}
									myAuthor={myAuthor}
									cardsByNote={cardsByNote}
									answers={answers}
									runs={runs}
									messageExtra={messageExtra}
									favours={favours}
								/>
							</>
						) : (
							<>
								{split === 0 && newSinceMarker}
								<AuthorGroup
									messages={group.messages}
									myAuthor={myAuthor}
									cardsByNote={cardsByNote}
									answers={answers}
									runs={runs}
									messageExtra={messageExtra}
									favours={favours}
								/>
							</>
						)}
					</Fragment>
				)
			})}
		</div>
	)
}

function AuthorGroup({
	messages,
	myAuthor,
	cardsByNote,
	answers,
	runs,
	messageExtra,
	favours,
}: {
	messages: Array<CrewMessageType>
	myAuthor: string
	// Cards, by the id of the note the admin wrote when answering each.
	cardsByNote: Map<string, CrewMessageType>
	// The answers agents posted side by side, by each answer's id.
	answers: Map<string, SideBySideType>
	runs: RunParts
	messageExtra?: (message: CrewMessageType) => ReactNode
	// The notes that asked a favour, by id.
	favours: ReadonlyMap<string, unknown>
}) {
	const first = messages[0]
	const mine = first.author === myAuthor
	const agent = isCrewKey(first.author) ? first.author : null

	if (first.author === GITHUB_AUTHOR) {
		return (
			<MessageGroup data-testid="crew-message-group" data-key={first.id}>
				<GithubLines messages={messages} messageExtra={messageExtra} />
			</MessageGroup>
		)
	}

	return (
		<MessageGroup data-testid="crew-message-group" data-key={first.id}>
			{messages.map((message, index) => {
				const asksYou = !!message.card && message.card.kind === 'question'
				const blocks = hasBlocks(message.body)
				const noteOn = cardsByNote.get(message.id)
				const sideBySideWith = answers.get(message.id)
				return (
					<Message
						key={message.id}
						id={messageElementId(message.id)}
						data-testid="crew-message"
						data-key={message.id}
						data-pending={isPendingMessage(message) || undefined}
						className="group/message data-pending:opacity-60"
					>
						{index > 0 ? (
							<span className="w-8 shrink-0" />
						) : (
							<MessageAvatar>
								{agent ? (
									<Link
										to="/room/$room"
										params={{ room: roomOf(agent) }}
										aria-label={displayName(agent)}
									>
										<AgentAvatar agent={agent} />
									</Link>
								) : isAdminAuthor(message.author) ? (
									<AdminAvatar name={message.authorName} />
								) : (
									<AgentAvatar agent="crew" />
								)}
							</MessageAvatar>
						)}
						<MessageContent>
							{index === 0 && (
								<MessageHeader>
									<span className="text-foreground text-sm font-semibold">
										{mine ? 'You' : message.authorName}
									</span>
									<span>{timeLabel(message.at)}</span>
									{mine && routedNote(message) && (
										<>
											<span aria-hidden>·</span>
											<RoutingCorrection message={message} />
										</>
									)}
								</MessageHeader>
							)}
							<MessageRunParts
								parts={runs.above.get(message.id)}
								message={message}
								place="above"
							/>
							{message.images.length > 0 && (
								<MessageImages images={message.images} align="start" />
							)}
							{message.card?.kind === 'change' ? (
								<ChangeCard message={message} />
							) : message.card && message.card.kind !== 'question' ? (
								<RoomCard message={message} />
							) : !message.body ? null : (
								<SpeakableBubble
									id={message.id}
									text={message.body}
									agent={speakerOf(message)}
									blocks={blocks}
								>
									<Bubble
										variant={asksYou && !message.answer ? 'waiting' : 'plain'}
										className={cn(
											'max-w-full min-w-0 whitespace-normal',
											blocks && 'w-full max-w-2xl'
										)}
									>
										<CrewText text={message.body} />
									</Bubble>
								</SpeakableBubble>
							)}
							{asksYou && <CardActions message={message} />}
							{sideBySideWith && (
								<AnswerPick answer={message} group={sideBySideWith} />
							)}
							<MessageRunParts
								parts={runs.under.get(message.id)}
								message={message}
								place="under"
							/>
							{favours.has(message.id) && (
								<FavourChip root={message.id} myAuthor={myAuthor} />
							)}
							{!isPendingMessage(message) && messageExtra?.(message)}
							{noteOn && (
								<MessageFooter data-testid="crew-message-note-on">
									Note on “{noteOn.card?.title ?? noteOn.body}”
								</MessageFooter>
							)}
							{mine &&
								message.routing?.kind === 'stack' &&
								!routedByClef(message) && (
									<MessageFooter>{routingNote(message.routing)}</MessageFooter>
								)}
						</MessageContent>
					</Message>
				)
			})}
		</MessageGroup>
	)
}

// CLEF routed the admin's message: in a shared room, or in a thread there.
// A thread's message has a routing only where CLEF routed it.
const routedByClef = (message: CrewMessageType) =>
	isSharedPlace(message.place) || isThreadPlace(message.place)

// Where CLEF, or the admin's correction, sent a message, if it routed it.
const routedNote = (message: CrewMessageType) =>
	routedByClef(message) ? (message.corrected ?? message.routing) : null

// Where the admin's own message went, in its header. Choosing another place
// corrects CLEF, and wakes any agent the message should have woken.
function RoutingCorrection({ message }: { message: CrewMessageType }) {
	const correct = useCorrectRouting()
	const shown = routedNote(message)
	if (!shown) return null
	const note = routingNote(shown)
	const label = message.corrected
		? `Corrected: ${note[0].toLowerCase()}${note.slice(1)}`
		: note
	return (
		<RoutingMenu
			label="Where should this have gone?"
			current={shown}
			includeStack={false}
			disabled={correct.isPending}
			testId="crew-routing-correct"
			className="hover:text-foreground hover:border-foreground/30 inline-flex items-center gap-1.5 self-center rounded-full border py-0.5 ps-1 pe-2"
			onChoose={(routing) =>
				correct.mutate(
					{ messageId: message.id, routing },
					{ onError: (error) => toastError(error.message) }
				)
			}
		>
			{shown.agents.length ? (
				<>
					<AgentAvatars agents={shown.agents} size="xs" />
					<span className="sr-only">{label}</span>
					<span aria-hidden>
						{message.corrected && 'Corrected: '}
						{crewNames(shown.agents)}
					</span>
				</>
			) : (
				<span className="ps-1">{label}</span>
			)}
		</RoutingMenu>
	)
}
