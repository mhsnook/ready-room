import { type ReactNode, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Plus, Settings, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
	BRIEF_ITEMS_MAX,
	BRIEF_LINE_MAX,
	BRIEF_TEXT_MAX,
	displayName,
	isCrewKey,
	learningTargetName,
	stageNames,
	threadStages,
	type ChecklistItemType,
	type CrewKey,
	type LearningType,
	type ThreadBriefType,
} from '../../../shared/crew'
import { useEditThreadBrief, workspaceQuery } from '@/lib/crew'
import { projectName, projectsQuery } from '@/lib/projects'
import type { ThreadRow } from '@/lib/open-threads'
import { AgentAvatar } from './crew-parts'

// The gear in a thread's address bar. Its dot says the thread has no goal
// yet.
export function ThreadBriefButton({ row }: { row: ThreadRow }) {
	const [open, setOpen] = useState(false)
	return (
		<>
			<Button
				variant="ghost"
				size="icon"
				title="Thread brief"
				className="relative"
				data-testid="thread-brief-button"
				onClick={() => setOpen(true)}
			>
				<span className="sr-only">Thread brief</span>
				<Settings />
				{row.stage === 'opened' && (
					<span
						className="bg-primary-700 absolute top-1.5 right-1.5 size-1.5 rounded-full"
						data-testid="thread-brief-dot"
					/>
				)}
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				{open && <BriefDialog row={row} onSaved={() => setOpen(false)} />}
			</Dialog>
		</>
	)
}

// Each row of a list carries a key of its own while it is edited, since its
// text changes as it is typed.
type Keyed<T> = T & { key: string }
type Draft = {
	context: string
	goal: string
	finishedWhen: Array<Keyed<ChecklistItemType>>
	adminTodos: Array<Keyed<ChecklistItemType>>
	learnings: Array<Keyed<LearningType>>
}

const keyed = <T,>(item: T): Keyed<T> => ({
	...item,
	key: crypto.randomUUID(),
})

const draftOf = (brief: ThreadBriefType): Draft => ({
	context: brief.context ?? '',
	goal: brief.goal ?? '',
	finishedWhen: brief.finishedWhen.map(keyed),
	adminTodos: brief.adminTodos.map(keyed),
	learnings: brief.learnings.map(keyed),
})

// Blank rows are dropped.
const filled = <T extends { text: string }>(items: Array<Keyed<T>>) =>
	items
		.map(({ key: _key, ...item }) => ({ ...item, text: item.text.trim() }))
		.filter((item) => item.text)

const editOf = (draft: Draft) => ({
	context: draft.context.trim(),
	goal: draft.goal.trim(),
	finishedWhen: filled(draft.finishedWhen),
	adminTodos: filled(draft.adminTodos),
	learnings: filled(draft.learnings),
})

// Only the fields the admin changed, so a save leaves alone what an agent
// edited while the dialog was open.
function changedSince(start: Draft, draft: Draft) {
	const before = editOf(start)
	const after = editOf(draft)
	return Object.fromEntries(
		Object.entries(after).filter(
			([field, value]) =>
				JSON.stringify(value) !==
				JSON.stringify(before[field as keyof typeof before])
		)
	)
}

function BriefDialog({
	row,
	onSaved,
}: {
	row: ThreadRow
	onSaved: () => void
}) {
	const edit = useEditThreadBrief()
	const [start] = useState(() => draftOf(row.thread.brief))
	const [draft, setDraft] = useState(start)
	const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change })
	const readOnly = !!row.closedAt
	const targets = learningTargets(row, draft.learnings)
	return (
		<DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
			<DialogHeader>
				<DialogTitle>Thread brief</DialogTitle>
				<StageStrip row={row} />
			</DialogHeader>
			<fieldset
				disabled={readOnly}
				className="space-y-5"
				data-testid="thread-brief"
			>
				<Field label="Context">
					<Textarea
						value={draft.context}
						maxLength={BRIEF_TEXT_MAX}
						rows={3}
						aria-label="Context"
						data-testid="thread-brief-context"
						onChange={(event) => set({ context: event.target.value })}
					/>
				</Field>
				<Field label="Goal">
					<Input
						value={draft.goal}
						maxLength={BRIEF_LINE_MAX}
						aria-label="Goal"
						data-testid="thread-brief-goal"
						onChange={(event) => set({ goal: event.target.value })}
					/>
				</Field>
				<Field label="Finished when">
					<Checklist
						label="Finished when"
						items={draft.finishedWhen}
						onChange={(finishedWhen) => set({ finishedWhen })}
						testId="thread-brief-finished"
					/>
				</Field>
				<Field label="To-dos">
					<p className="text-muted-foreground text-meta">Yours</p>
					<Checklist
						label="Your to-dos"
						items={draft.adminTodos}
						onChange={(adminTodos) => set({ adminTodos })}
						testId="thread-brief-todos"
					/>
					<MembersTodos row={row} />
				</Field>
				<Field label="Learned">
					<p className="text-muted-foreground text-meta">
						Each one you keep goes to its target when the thread closes.
					</p>
					<Learnings
						learnings={draft.learnings}
						targets={targets}
						onChange={(learnings) => set({ learnings })}
					/>
				</Field>
			</fieldset>
			{!readOnly && (
				<DialogFooter className="flex-row justify-end gap-2">
					<DialogClose asChild>
						<Button variant="ghost">Cancel</Button>
					</DialogClose>
					<Button
						disabled={edit.isPending}
						data-testid="thread-brief-save"
						onClick={() =>
							edit.mutate(
								{ root: row.root.id, edit: changedSince(start, draft) },
								{ onSuccess: onSaved }
							)
						}
					>
						Save
					</Button>
				</DialogFooter>
			)}
		</DialogContent>
	)
}

function StageStrip({ row }: { row: ThreadRow }) {
	return (
		<ol
			className="text-meta flex flex-wrap items-center gap-1.5"
			data-testid="thread-brief-stage"
			data-state={row.stage}
		>
			{threadStages.map((stage, index) => (
				<li key={stage} className="flex items-center gap-1.5">
					{index > 0 && <span className="text-muted-foreground">→</span>}
					<span
						aria-current={stage === row.stage ? 'step' : undefined}
						className={cn(
							'rounded px-1.5',
							stage === row.stage
								? 'bg-primary-100 text-primary-800 font-semibold'
								: 'text-muted-foreground'
						)}
					>
						{stageNames[stage]}
					</span>
				</li>
			))}
		</ol>
	)
}

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<section className="space-y-1.5">
			<h3 className="text-sm font-semibold">{label}</h3>
			{children}
		</section>
	)
}

export const tick = 'size-4 shrink-0 accent-current'

// A list the dialog edits a row at a time, each row with its own controls
// and a Remove, and an Add at its foot.
function EditableRows<T extends object>({
	items,
	onChange,
	newItem,
	testId,
	children,
}: {
	items: Array<Keyed<T>>
	onChange: (items: Array<Keyed<T>>) => void
	// Null when there is nothing to add.
	newItem: (() => T) | null
	testId: string
	children: (item: Keyed<T>, change: (part: Partial<T>) => void) => ReactNode
}) {
	return (
		<ul className="space-y-1.5" data-testid={testId}>
			{items.map((item) => (
				<li key={item.key} className="flex flex-wrap items-center gap-2">
					{children(item, (part) =>
						onChange(
							items.map((old) => (old === item ? { ...old, ...part } : old))
						)
					)}
					<Button
						variant="ghost"
						size="icon"
						className="size-7 shrink-0"
						aria-label="Remove"
						onClick={() => onChange(items.filter((old) => old !== item))}
					>
						<X />
					</Button>
				</li>
			))}
			{newItem && items.length < BRIEF_ITEMS_MAX && (
				<li>
					<Button
						variant="ghost"
						size="sm"
						className="h-7 px-1.5"
						onClick={() => onChange([...items, keyed(newItem())])}
					>
						<Plus /> Add
					</Button>
				</li>
			)}
		</ul>
	)
}

function Checklist({
	label,
	items,
	onChange,
	testId,
}: {
	label: string
	items: Array<Keyed<ChecklistItemType>>
	onChange: (items: Array<Keyed<ChecklistItemType>>) => void
	testId: string
}) {
	return (
		<EditableRows
			items={items}
			onChange={onChange}
			newItem={() => ({ text: '', done: false })}
			testId={testId}
		>
			{(item, change) => (
				<>
					<input
						type="checkbox"
						className={tick}
						checked={item.done}
						aria-label={`${item.text || 'This item'} is done`}
						onChange={(event) => change({ done: event.target.checked })}
					/>
					<Input
						value={item.text}
						maxLength={BRIEF_LINE_MAX}
						aria-label={label}
						className="h-8 flex-1"
						onChange={(event) => change({ text: event.target.value })}
					/>
				</>
			)}
		</EditableRows>
	)
}

// An agent's own to-dos in the thread, which it keeps with its to-do tools.
function MembersTodos({ row }: { row: ThreadRow }) {
	const workspaces = useQueries({
		queries: row.faces.map((agent) => workspaceQuery(agent)),
	})
	const owed = row.faces.flatMap((agent, index) =>
		(workspaces[index]?.data?.todos ?? [])
			.filter((todo) => todo.thread === row.root.id)
			.map((todo) => ({ agent, todo }))
	)
	if (!owed.length) return null
	return (
		<ul className="space-y-1 pt-1" data-testid="thread-brief-member-todos">
			{owed.map(({ agent, todo }) => (
				<li key={todo.id} className="flex items-center gap-2 text-sm">
					<AgentAvatar agent={agent} size="sm" />
					<span
						className={cn(todo.done && 'text-muted-foreground line-through')}
					>
						{todo.text}
					</span>
				</li>
			))}
		</ul>
	)
}

type Target = LearningType['target']

const targetKey = (target: Target) =>
	'agent' in target ? `agent:${target.agent}` : `project:${target.project}`

// Who a learning can go to: the thread's agents, its project, and wherever
// one already points.
function learningTargets(
	row: ThreadRow,
	learnings: ReadonlyArray<LearningType>
): Array<Target> {
	const all: Array<Target> = [
		...row.faces.map((agent: CrewKey) => ({ agent })),
		...(row.project ? [{ project: row.project }] : []),
		...learnings.map((learning) => learning.target),
	]
	return [...new Map(all.map((target) => [targetKey(target), target])).values()]
}

function Learnings({
	learnings,
	targets,
	onChange,
}: {
	learnings: Array<Keyed<LearningType>>
	targets: Array<Target>
	onChange: (learnings: Array<Keyed<LearningType>>) => void
}) {
	const { data: projects = [] } = useQuery(projectsQuery())
	const items = targets.map((target) => ({
		value: targetKey(target),
		label:
			'agent' in target
				? learningTargetName(target)
				: `${projectName(projects, target.project)}'s rules`,
	}))
	const first = targets[0]
	return (
		<EditableRows
			items={learnings}
			onChange={onChange}
			// The room fills in `by` for a new one.
			newItem={
				first ? () => ({ text: '', by: '', target: first, keep: true }) : null
			}
			testId="thread-brief-learnings"
		>
			{(learning, change) => (
				<>
					<input
						type="checkbox"
						className={tick}
						checked={learning.keep}
						aria-label={`Keep "${learning.text}"`}
						onChange={(event) => change({ keep: event.target.checked })}
					/>
					<Input
						value={learning.text}
						maxLength={BRIEF_LINE_MAX}
						aria-label="Learning"
						className="h-8 min-w-48 flex-1"
						onChange={(event) => change({ text: event.target.value })}
					/>
					<Select
						value={targetKey(learning.target)}
						items={items}
						onValueChange={(value) => {
							const target = targets.find((one) => targetKey(one) === value)
							if (target) change({ target })
						}}
					>
						<SelectTrigger
							className="text-meta h-8 w-auto gap-1"
							aria-label="Where it goes"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{items.map((item) => (
								<SelectItem key={item.value} value={item.value}>
									{item.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					{learning.by && (
						<span className="text-muted-foreground text-meta">
							by {byName(learning.by)}
						</span>
					)}
				</>
			)}
		</EditableRows>
	)
}

const byName = (by: string) => (isCrewKey(by) ? displayName(by) : 'you')
