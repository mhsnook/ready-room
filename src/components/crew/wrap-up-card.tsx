import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Circle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toastError } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { timeOrDay } from '@/lib/format'
import { projectName, projectsQuery } from '@/lib/projects'
import { threadsQuery, useAnswerCard } from '@/lib/crew'
import { openingLines } from '../../../shared/blocks'
import { plural } from '../../../shared/standards'
import {
	displayName,
	isCrewKey,
	learningTargetName,
	wrapUpAnswers,
	wrapUpChoices,
	undecided,
	wrapUpState,
	type CrewKey,
	type CrewMessageType,
	type LeftoverToType,
	type WrapUpType,
} from '../../../shared/crew'
import { itemRef } from '../../../shared/pull-request-items'
import { listTypes } from '../../../shared/thread-lists'
import { CardFrame, useCardResolved } from './card-fold'
import { AgentAvatar, ProjectAvatar, CrewText } from './crew-parts'
import { DestinationPicker } from './destination-picker'
import { ListOutcome } from './list-outcome'
import {
	draftOf,
	ItemLine,
	outcomeOf,
	OutcomePicker,
	type OutcomeDraft,
} from './outcome-picker'
import { tick } from './thread-brief'

// A member's proposal to close its thread. Folded once answered, to one
// line saying how.
export function WrapUpCard({
	message,
	wrapUp,
}: {
	message: CrewMessageType
	wrapUp: WrapUpType
}) {
	return (
		<CardFrame
			message={message}
			label="Ready to wrap"
			brief={[message.body]}
			summary={{
				title: openingLines(message.body, 120),
				outcome: message.answer && wrapUpOutcome(message.answer, wrapUp),
			}}
		>
			<WrapUpBody message={message} wrapUp={wrapUp} />
		</CardFrame>
	)
}

// The folded card's line: "Closed, 10:42 · 2 learnings kept · 1 leftover
// to Miles", from the choices the room saved on the card at close.
export function wrapUpOutcome(
	answer: NonNullable<CrewMessageType['answer']>,
	wrapUp: WrapUpType
) {
	const when = timeOrDay(answer.at)
	switch (answer.actionId) {
		case 'keep-working':
			return `Kept working, ${when}`
		case 'closed':
			return `Closed, ${when}, without this wrap-up`
		case 'close': {
			const kept = wrapUp.learnings.filter((learning) => learning.keep).length
			const sent = new Map<CrewKey, number>()
			for (const { to } of wrapUp.leftovers) {
				if ('agent' in to) sent.set(to.agent, (sent.get(to.agent) ?? 0) + 1)
			}
			return [
				`Closed, ${when}`,
				...(kept ? [`${plural(kept, 'learning', 'learnings')} kept`] : []),
				...[...sent].map(
					([agent, count]) =>
						`${plural(count, 'leftover', 'leftovers')} to ${displayName(agent)}`
				),
				...(wrapUp.pullRequest?.length
					? [`${plural(wrapUp.pullRequest.length, 'item', 'items')} settled`]
					: []),
			].join(' · ')
		}
		default:
			return answer.label
	}
}

// The card's body, with the admin's ticks until they answer; read-only
// after, showing what the room saved.
export function WrapUpBody({
	message,
	wrapUp,
}: {
	message: CrewMessageType
	wrapUp: WrapUpType
}) {
	const resolved = useCardResolved()
	const answer = useAnswerCard()
	const { data: projects = [] } = useQuery(projectsQuery())
	const { data: thread } = useQuery({
		...threadsQuery(),
		select: (list) =>
			list.threads.find((one) => one.root.id === message.parent),
	})
	const [outcomes, setOutcomes] = useState<
		Readonly<Record<number, OutcomeDraft>>
	>({})
	// Until the card is answered, the thread's own items as they are now.
	const items = message.answer
		? (wrapUp.pullRequest ?? [])
		: (thread ? undecided(thread) : []).map(({ id, text, proposal }) => {
				const draft =
					outcomes[id] ??
					draftOf(text, proposal?.to ?? listTypes.pullRequest.unsettled)
				return { id, text, draft, to: outcomeOf(draft) }
			})
	const unfinished = items.filter(({ to }) => !to)
	// Without the thread, its items are not on the card yet.
	const blocked = !thread
		? 'Loading what the thread holds'
		: unfinished.length > 0 &&
			`Finish ${unfinished.map(({ id }) => itemRef(id)).join(', ')} to close`
	const [picked, setPicked] = useState(() => wrapUpChoices(wrapUp))
	const choices = resolved ? wrapUpChoices(wrapUp) : picked
	const leftoverState = !message.answer
		? 'waiting'
		: message.answer.actionId === 'close'
			? 'settled'
			: 'proposed'
	const send = (actionId: 'close' | 'keep-working') =>
		answer.mutate(
			{
				messageId: message.id,
				actionId,
				wrapUp:
					actionId === 'close'
						? {
								...choices,
								pullRequest: items.flatMap(({ id, to }) =>
									to ? [{ id, to }] : []
								),
							}
						: undefined,
			},
			{ onError: (error) => toastError(error.message) }
		)
	const destinations = [
		...new Set([
			...(thread?.members ?? []),
			...(isCrewKey(message.author) ? [message.author] : []),
		]),
	]
		.flatMap(
			(agent): Array<LeftoverToType> => [
				{ agent, as: 'todo' },
				{ agent, as: 'open-item' },
			]
		)
		.concat({ dropped: true })
	return (
		<div
			className="space-y-3"
			data-testid="thread-wrap-up"
			data-state={wrapUpState(message.answer)}
			data-key={message.id}
		>
			<div className="text-sm">
				<CrewText text={message.body} />
			</div>
			{wrapUp.finishedWhen.length > 0 && (
				<Part title="Finished when">
					{wrapUp.finishedWhen.map((item, index) => (
						<li
							// Two items may share a text.
							// oxlint-disable-next-line react/no-array-index-key
							key={index}
							className="flex items-start gap-2"
						>
							{item.done ? (
								<Check className="text-primary-700 mt-0.5 size-4 shrink-0" />
							) : (
								<Circle className="text-muted-foreground mt-0.5 size-4 shrink-0" />
							)}
							{item.text}
						</li>
					))}
				</Part>
			)}
			{wrapUp.learnings.length > 0 && (
				<Part title="Learnings to keep">
					{wrapUp.learnings.map((learning, index) => (
						<li
							// oxlint-disable-next-line react/no-array-index-key
							key={index}
							className="flex items-start gap-2"
							data-testid="thread-wrap-up-learning"
						>
							<input
								type="checkbox"
								className={cn(tick, 'mt-0.5')}
								checked={choices.keep[index]}
								disabled={resolved}
								aria-label={`Keep "${learning.text}"`}
								onChange={(event) =>
									setPicked({
										...picked,
										keep: picked.keep.with(index, event.target.checked),
									})
								}
							/>
							<span className="flex-1">{learning.text}</span>
							<span className="text-muted-foreground text-meta flex shrink-0 items-center gap-1">
								{'agent' in learning.target ? (
									<AgentAvatar agent={learning.target.agent} size="xs" />
								) : (
									<ProjectAvatar
										project={{
											key: learning.target.project,
											name: projectName(projects, learning.target.project),
										}}
										size="xs"
									/>
								)}
								{'agent' in learning.target
									? learningTargetName(learning.target)
									: `${projectName(projects, learning.target.project)}'s rules`}
							</span>
						</li>
					))}
				</Part>
			)}
			{wrapUp.leftovers.length > 0 && (
				<Part title={listTypes.leftovers.title}>
					{wrapUp.leftovers.map((leftover, index) => (
						<li
							// oxlint-disable-next-line react/no-array-index-key
							key={index}
							className="flex items-center gap-2"
							data-testid="thread-wrap-up-leftover"
						>
							<span className="flex-1">{leftover.text}</span>
							<ListOutcome
								list="leftovers"
								to={choices.leftovers[index]}
								state={leftoverState}
								picker={
									<DestinationPicker
										label={`Where "${leftover.text}" goes`}
										value={choices.leftovers[index]}
										options={destinations}
										keyOf={listTypes.leftovers.name}
										nameOf={listTypes.leftovers.name}
										onChoose={(to) =>
											setPicked({
												...picked,
												leftovers: picked.leftovers.with(index, to),
											})
										}
									/>
								}
							/>
						</li>
					))}
				</Part>
			)}
			{items.length > 0 && (
				<Part title={listTypes.pullRequest.title}>
					{items.map((item) => (
						<li
							key={item.id}
							className="space-y-1.5 py-1"
							data-testid="thread-wrap-up-item"
							data-state={message.answer ? 'settled' : 'waiting'}
							data-key={item.id}
						>
							<ItemLine id={item.id} text={item.text} />
							<ListOutcome
								list="pullRequest"
								to={item.to}
								state={message.answer ? 'settled' : 'waiting'}
								picker={
									'draft' in item && (
										<OutcomePicker
											id={item.id}
											draft={item.draft}
											onChange={(draft) =>
												setOutcomes({ ...outcomes, [item.id]: draft })
											}
										/>
									)
								}
							/>
						</li>
					))}
				</Part>
			)}
			{!resolved && (
				<div className="flex flex-wrap gap-1">
					<Button
						size="sm"
						disabled={answer.isPending || !!blocked}
						data-testid="thread-wrap-up-close"
						onClick={() => send('close')}
					>
						{wrapUpAnswers.close}
					</Button>
					<Button
						size="sm"
						variant="ghost"
						disabled={answer.isPending}
						data-testid="thread-wrap-up-keep"
						onClick={() => send('keep-working')}
					>
						{wrapUpAnswers['keep-working']}
					</Button>
					{blocked && (
						<span
							className="text-muted-foreground self-center text-xs"
							data-testid="thread-wrap-up-blocked"
						>
							{blocked}
						</span>
					)}
				</div>
			)}
		</div>
	)
}

function Part({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="space-y-1">
			<p className="text-muted-foreground text-xs font-medium">{title}</p>
			<ul className="space-y-1 text-sm">{children}</ul>
		</div>
	)
}
