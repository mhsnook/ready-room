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
import { plural } from '../../../shared/standards'
import {
	displayName,
	isCrewKey,
	learningTargetName,
	wrapUpAnswers,
	wrapUpState,
	type CrewKey,
	type CrewMessageType,
	type LeftoverToType,
	type ProjectType,
	type WrapUpChoicesType,
	type WrapUpType,
} from '../../../shared/crew'
import { AgentAvatar, ProjectAvatar, CrewText } from './crew-parts'

type Projects = ReadonlyArray<Pick<ProjectType, 'key' | 'name'>>

// A member's proposal to close its thread, with the admin's ticks on it
// until they answer.
export function WrapUpCard({
	message,
	wrapUp,
}: {
	message: CrewMessageType
	wrapUp: WrapUpType
}) {
	const answer = useAnswerCard()
	const { data: projects = [] } = useQuery(projectsQuery())
	const { data: members = [] } = useQuery({
		...threadsQuery(),
		select: (list) =>
			list.threads.find((thread) => thread.root.id === message.parent)
				?.members ?? [],
	})
	const [choices, setChoices] = useState<WrapUpChoicesType>(() => ({
		keep: wrapUp.learnings.map((learning) => learning.keep),
		leftovers: wrapUp.leftovers.map((leftover) => leftover.to),
	}))
	return (
		<WrapUpCardFace
			message={message}
			wrapUp={wrapUp}
			members={members}
			projects={projects}
			choices={choices}
			onChoices={setChoices}
			busy={answer.isPending}
			onAnswer={(actionId) =>
				answer.mutate(
					{
						messageId: message.id,
						actionId,
						wrapUp: actionId === 'close' ? choices : undefined,
					},
					{ onError: (error) => toastError(error.message) }
				)
			}
		/>
	)
}

const leftoverKey = (to: LeftoverToType) =>
	'agent' in to ? `${to.agent}:${to.as}` : 'dropped'

const leftoverName = (to: LeftoverToType) =>
	'agent' in to
		? `${displayName(to.agent)}'s ${to.as === 'todo' ? 'to-dos' : 'open items'}`
		: 'Dropped'

// "2 learnings kept · 1 leftover to Miles", as the admin closed it.
export function wrapUpSummary(wrapUp: WrapUpType) {
	const kept = wrapUp.learnings.filter((learning) => learning.keep).length
	const sent = new Map<CrewKey, number>()
	for (const { to } of wrapUp.leftovers) {
		if ('agent' in to) sent.set(to.agent, (sent.get(to.agent) ?? 0) + 1)
	}
	return [
		...(kept ? [`${plural(kept, 'learning', 'learnings')} kept`] : []),
		...[...sent].map(
			([agent, count]) =>
				`${plural(count, 'leftover', 'leftovers')} to ${displayName(agent)}`
		),
	]
}

// The card's one line once it is answered, by `data-state`.
function answeredLine(message: CrewMessageType, wrapUp: WrapUpType) {
	const answer = message.answer!
	switch (answer.actionId) {
		case 'keep-working':
			return `Kept working, ${timeOrDay(answer.at)}`
		case 'close':
			return [`Closed, ${timeOrDay(answer.at)}`, ...wrapUpSummary(wrapUp)].join(
				' · '
			)
		case 'closed':
			return `Closed, ${timeOrDay(answer.at)}, without this wrap-up`
		default:
			return answer.label
	}
}

export function WrapUpCardFace({
	message,
	wrapUp,
	members,
	projects,
	choices,
	onChoices,
	onAnswer,
	busy,
}: {
	message: CrewMessageType
	wrapUp: WrapUpType
	members: ReadonlyArray<CrewKey>
	projects: Projects
	choices: WrapUpChoicesType
	onChoices: (choices: WrapUpChoicesType) => void
	onAnswer: (actionId: 'close' | 'keep-working') => void
	busy: boolean
}) {
	const state = wrapUpState(message.answer)
	if (state !== 'waiting') {
		return (
			<p
				className={cn(
					'text-muted-foreground flex items-center gap-1.5 px-1 text-xs',
					state === 'withdrawn' && 'italic opacity-75'
				)}
				data-testid="thread-wrap-up"
				data-state={state}
				data-key={message.id}
			>
				{state === 'closed' && <Check className="size-3.5" />}
				{answeredLine(message, wrapUp)}
			</p>
		)
	}
	const destinations = [
		...new Set([
			...members,
			...(isCrewKey(message.author) ? [message.author] : []),
			...wrapUp.leftovers.flatMap(({ to }) =>
				'agent' in to ? [to.agent] : []
			),
		]),
	].flatMap(
		(agent): Array<LeftoverToType> => [
			{ agent, as: 'todo' },
			{ agent, as: 'open-item' },
		]
	)
	const options = [...destinations, { dropped: true as const }].map((to) => ({
		value: leftoverKey(to),
		label: leftoverName(to),
		to,
	}))
	return (
		<div
			className="bg-card w-full max-w-xl space-y-3 rounded-lg border p-3"
			data-testid="thread-wrap-up"
			data-state={state}
			data-key={message.id}
		>
			<p className="text-primary-800 text-xs font-semibold">Ready to wrap</p>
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
								className="mt-0.5 size-4 shrink-0 accent-current"
								checked={choices.keep[index]}
								aria-label={`Keep "${learning.text}"`}
								onChange={(event) =>
									onChoices({
										...choices,
										keep: choices.keep.with(index, event.target.checked),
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
								{learningTargetName(learning.target)}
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
							<Select
								value={leftoverKey(choices.leftovers[index])}
								items={options}
								onValueChange={(value) => {
									const to = options.find(
										(option) => option.value === value
									)?.to
									if (to) {
										onChoices({
											...choices,
											leftovers: choices.leftovers.with(index, to),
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
						</li>
					))}
				</Part>
			)}
			<div className="flex flex-wrap gap-1">
				<Button
					size="sm"
					disabled={busy}
					data-testid="thread-wrap-up-close"
					onClick={() => onAnswer('close')}
				>
					{wrapUpAnswers.close}
				</Button>
				<Button
					size="sm"
					variant="ghost"
					disabled={busy}
					data-testid="thread-wrap-up-keep"
					onClick={() => onAnswer('keep-working')}
				>
					{wrapUpAnswers['keep-working']}
				</Button>
			</div>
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
