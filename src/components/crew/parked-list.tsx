import { useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Check, ExternalLink, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toastError } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { dayLabel } from '@/lib/format'
import { parkedPrompt } from '@/lib/claude-session'
import { projectsQuery } from '@/lib/projects'
import { parkedQuery, useEditParked, useSettleItems } from '@/lib/rituals'
import { githubPrefix } from '../../../shared/crew'
import { itemRef, type ItemOutcomeType } from '../../../shared/item-outcomes'
import { PARKED_BATCH_MAX, type ParkedItemType } from '../../../shared/rituals'
import { ClaudeSessionLink } from './claude-session-link'
import { EditableEntry } from './editable-entry'
import { ItemStateChip } from './item-state'
import { useFlashedEntry } from './thread-items'
import { Empty } from './workspace-parts'

const fail = (error: Error) => toastError(error.message)

type PullRequestGroup = {
	key: string
	items: Array<ParkedItemType>
}

// One group for each pull request, in the order the list comes: the pull
// request with the oldest parked item first.
function byPullRequest(items: Array<ParkedItemType>) {
	const groups = new Map<string, PullRequestGroup>()
	for (const item of items) {
		const key = `${item.project} ${item.repo} ${item.number}`
		const group = groups.get(key) ?? { key, items: [] }
		group.items.push(item)
		groups.set(key, group)
	}
	return [...groups.values()]
}

// What the admin parked of what closed pull requests left, and what a thread
// closed with it still to decide: one project's in its room's details, or
// every project's on the settings page. The text is from GitHub, so it is
// shown as plain text only.
export function ParkedList({
	project,
	shownItem,
}: {
	project?: string
	// The item a link led to, shown also when it is settled.
	shownItem?: number
}) {
	const { data: all } = useSuspenseQuery(parkedQuery())
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const [showAll, setShowAll] = useState(false)
	const mine = all.filter(
		(item) => (!project || item.project === project) && item.state !== 'waiting'
	)
	const shown = mine.filter(
		(item) => showAll || item.state === 'parked' || item.id === shownItem
	)
	const settled = mine.filter((item) => item.state !== 'parked').length
	const settle = useSettleItems()
	const edit = useEditParked()
	const busy = settle.isPending || edit.isPending
	const projectName = (key: string) =>
		projects.find((one) => one.key === key)?.name ?? key

	return (
		<div className="space-y-3 text-sm" data-testid="parked">
			<p className="text-muted-foreground">
				What closed pull requests left unchecked and you parked for later, or
				that still waited when you closed their thread. Tick what is done, drop
				what is not worth doing. The crew does too.
			</p>
			{shown.length ? (
				<ul className="space-y-4">
					{byPullRequest(shown).map((group) => {
						const first = group.items[0]
						const parked = group.items.filter((item) => item.state === 'parked')
						return (
							<li
								key={group.key}
								className="space-y-2"
								data-testid="parked-pr"
								data-key={`${first.repo}#${first.number}`}
							>
								<div className="flex items-start gap-2">
									<a
										href={first.prUrl}
										target="_blank"
										rel="noreferrer"
										className="min-w-0 flex-1 hover:underline"
									>
										<span className="font-semibold">
											{githubPrefix(projects, first)}#{first.number}
										</span>{' '}
										{first.prTitle}
										{!project && (
											<span className="text-muted-foreground">
												{' '}
												· {projectName(first.project)}
											</span>
										)}
									</a>
									{parked.length > 1 && (
										<Button
											variant="ghost"
											size="sm"
											className="-my-1 shrink-0"
											disabled={busy}
											onClick={() =>
												settle.mutate(
													{
														ids: parked
															.slice(0, PARKED_BATCH_MAX)
															.map((item) => item.id),
														outcome: 'not-an-issue',
													},
													{ onError: fail }
												)
											}
											data-testid="parked-drop-all"
										>
											Drop all {Math.min(parked.length, PARKED_BATCH_MAX)}
										</Button>
									)}
								</div>
								<ul className="space-y-2">
									{group.items.map((item) => (
										<ParkedEntry
											key={item.id}
											item={item}
											busy={busy}
											shown={item.id === shownItem}
											onSettle={(outcome) =>
												settle.mutateAsync({ ids: [item.id], outcome })
											}
											onSave={(text) => edit.mutateAsync({ id: item.id, text })}
										/>
									))}
								</ul>
							</li>
						)
					})}
				</ul>
			) : (
				<Empty>{mine.length ? 'Nothing parked.' : 'Nothing parked yet.'}</Empty>
			)}
			{settled > 0 && (
				<Button
					variant="ghost"
					size="sm"
					className="-ms-2"
					onClick={() => setShowAll((value) => !value)}
					data-testid="parked-show-all"
				>
					{showAll ? 'Show only what is parked' : `Show ${settled} settled`}
				</Button>
			)}
		</div>
	)
}

function ParkedEntry({
	item,
	busy,
	shown,
	onSettle,
	onSave,
}: {
	item: ParkedItemType
	busy: boolean
	shown: boolean
	onSettle: (outcome: ItemOutcomeType) => Promise<unknown>
	onSave: (text: string) => Promise<unknown>
}) {
	const parked = item.state === 'parked'
	const done = item.state === 'fixed-elsewhere'
	const entry = useFlashedEntry(shown)
	return (
		<EditableEntry
			entryRef={entry}
			id={item.id}
			text={item.text}
			label="Parked item"
			leading={
				<button
					type="button"
					aria-pressed={done}
					aria-label="Done"
					disabled={busy || item.state === 'filed'}
					onClick={() =>
						void onSettle(done ? 'parked' : 'fixed-elsewhere').catch(fail)
					}
					className={cn(
						'mt-0.5 grid size-5 shrink-0 place-items-center rounded border',
						done && 'bg-primary-700 border-primary-700 text-paper'
					)}
					data-testid="parked-done"
				>
					{done && <Check className="size-3.5" />}
				</button>
			}
			busy={busy}
			onSave={onSave}
			onDelete={() => onSettle(parked ? 'not-an-issue' : 'parked')}
			deleteLabel={parked ? 'Drop this item' : 'Put this item back'}
			deleteIcon={parked ? <X /> : <Undo2 />}
			quiet
			testId="parked-item"
		>
			<span
				className={cn(
					!parked && 'text-muted-foreground',
					item.state === 'not-an-issue' && 'line-through'
				)}
				data-testid="parked-text"
				data-state={item.state}
			>
				{item.text}
			</span>
			<span className="text-muted-foreground block text-xs">
				{!parked && (
					<>
						<ItemStateChip state={item.state} issue={item.issue} />{' '}
					</>
				)}
				{itemRef(item.id)} · {item.heading ? `${item.heading} · ` : ''}
				<a
					href={item.source}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-0.5 hover:underline"
				>
					{item.source === item.prUrl ? 'description' : 'comment'}
					<ExternalLink className="size-3" />
				</a>
				{' · '}
				{dayLabel(item.at)}
				{parked && (
					<ClaudeSessionLink
						compact
						className="ms-2 align-middle"
						prompt={parkedPrompt(item)}
						repo={item.repo}
					/>
				)}
			</span>
		</EditableEntry>
	)
}
