import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Circle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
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
	wrapUpState,
	type CrewKey,
	type CrewMessageType,
	type LeftoverToType,
	type WrapUpType,
} from '../../../shared/crew'
import { CardFrame, useCardResolved } from './card-fold'
import { AgentAvatar, ProjectAvatar, CrewText } from './crew-parts'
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

const leftoverKey = (to: LeftoverToType) =>
	'agent' in to ? `${to.agent}:${to.as}` : 'dropped'

const leftoverName = (to: LeftoverToType) =>
	'agent' in to
		? `${displayName(to.agent)}'s ${to.as === 'todo' ? 'to-dos' : 'open items'}`
		: 'Dropped'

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
	const { data: members = [] } = useQuery({
		...threadsQuery(),
		select: (list) =>
			list.threads.find((thread) => thread.root.id === message.parent)?.members,
	})
	const [picked, setPicked] = useState(() => wrapUpChoices(wrapUp))
	const choices = resolved ? wrapUpChoices(wrapUp) : picked
	const send = (actionId: 'close' | 'keep-working') =>
		answer.mutate(
			{
				messageId: message.id,
				actionId,
				wrapUp: actionId === 'close' ? choices : undefined,
			},
			{ onError: (error) => toastError(error.message) }
		)
	const options = [
		...new Set([
			...members,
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
		.map((to) => ({ value: leftoverKey(to), label: leftoverName(to), to }))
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
				<Part title="Leftovers">
					{wrapUp.leftovers.map((leftover, index) => (
						<li
							// oxlint-disable-next-line react/no-array-index-key
							key={index}
							className="flex items-center gap-2"
							data-testid="thread-wrap-up-leftover"
						>
							<span className="flex-1">{leftover.text}</span>
							{resolved ? (
								<span className="text-muted-foreground text-meta">
									{leftoverName(choices.leftovers[index])}
								</span>
							) : (
								<Select
									value={leftoverKey(choices.leftovers[index])}
									items={options}
									onValueChange={(value) => {
										const to = options.find(
											(option) => option.value === value
										)?.to
										if (to) {
											setPicked({
												...picked,
												leftovers: picked.leftovers.with(index, to),
											})
										}
									}}
								>
									<SelectTrigger
										className="text-meta h-8 w-auto gap-1"
										aria-label={`Where "${leftover.text}" goes`}
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{options.map((option) => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</li>
					))}
				</Part>
			)}
			{!resolved && (
				<div className="flex flex-wrap gap-1">
					<Button
						size="sm"
						disabled={answer.isPending}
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
