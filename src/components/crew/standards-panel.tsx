import {
	type CSSProperties,
	type FormEvent,
	type ReactNode,
	useState,
} from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
	ArrowUpRight,
	CalendarClock,
	ChevronRight,
	EqualNot,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { toastError } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { dayLabel } from '@/lib/format'
import { projectsQuery } from '@/lib/projects'
import {
	standardsQuery,
	useAddStandard,
	useEditStandard,
	useSetAdoption,
	useSweep,
} from '@/lib/standards'
import { activeCrew, displayName, type ProjectType } from '../../../shared/crew'
import {
	ADOPTION_NOTE_MAX,
	adoptionLabels,
	adoptionOf,
	canSweep,
	projectStanding,
	reviewOverdue,
	settledGrid,
	settledRow,
	STANDARD_DETECT_MAX,
	STANDARD_NAME_MAX,
	STANDARD_NOTES_MAX,
	STANDARD_RULE_MAX,
	STANDARD_TEMPLATE_MAX,
	standingLine,
	untouched,
	type AdoptionStateType,
	type AdoptionType,
	type StandardType,
} from '../../../shared/standards'
import { Empty, Section } from './workspace-parts'

// The room keeps review days in UTC, so "overdue" is judged in UTC too.
const today = () => new Date().toISOString().slice(0, 10)

const states: Array<AdoptionStateType> = [
	'meets',
	'delegated',
	'differs',
	'not-yet',
]

const sweepers = activeCrew.filter(canSweep)

const count = (marks: Array<boolean>) => marks.filter(Boolean).length

const settledTotal = (grid: Array<Array<boolean>>) =>
	grid.reduce((sum, row) => sum + count(row), 0)

// The Ready Room's details, and the settings page: how far the fleet is,
// every repository against each standard in force, and every standard.
export function StandardsPanel() {
	const { data } = useSuspenseQuery(standardsQuery())
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const [adding, setAdding] = useState(false)
	const inForce = data.standards.filter((s) => s.status === 'in-force')
	const retired = data.standards.filter((s) => s.status === 'retired')
	const proposed = data.standards.filter((s) => s.status === 'proposed')
	const repos = projects.flatMap((project) => project.repos)
	const grid = settledGrid(inForce, data.adoption, repos)
	const cells = inForce.length * repos.length
	const settled = settledTotal(grid)
	return (
		<section className="@container space-y-6" data-testid="standards-panel">
			<header className="flex items-start gap-4">
				<div className="me-auto space-y-1">
					<h2 className="text-lg font-semibold">Fleet standards</h2>
					<p className="text-muted-foreground max-w-md text-sm">
						Practices every repository should adopt. Settled means it meets the
						standard, delegates it, or differs with your sign-off.
					</p>
				</div>
				{cells > 0 && (
					<div className="shrink-0 text-end" data-testid="standards-total">
						<p className="text-2xl font-bold tabular-nums">
							{settled} / {cells}
						</p>
						<p className="text-muted-foreground text-xs">
							settled · {cells - settled} to go
						</p>
					</div>
				)}
			</header>
			{inForce.length > 0 && repos.length > 0 && (
				<ol
					className="grid grid-cols-2 gap-x-4 gap-y-3 @xl:grid-cols-[repeat(var(--standards),minmax(0,1fr))]"
					style={{ '--standards': inForce.length } as CSSProperties}
					data-testid="standards-strips"
				>
					{inForce.map((standard, index) => (
						<li
							key={standard.id}
							className="min-w-0 space-y-1.5"
							data-testid="standards-strip"
							data-id={standard.id}
						>
							<Strip marks={grid[index]} />
							<p
								className="text-muted-foreground truncate text-xs"
								title={standard.name}
							>
								{index + 1} · {standard.name}
								<span className="sr-only">
									: {count(grid[index])} of {repos.length} settled
								</span>
							</p>
						</li>
					))}
				</ol>
			)}
			{inForce.length ? (
				<>
					<AdoptionMatrix
						standards={inForce}
						adoption={data.adoption}
						projects={projects}
						grid={grid}
					/>
					<ul className="space-y-3">
						{inForce.map((standard, index) => (
							<li key={standard.id}>
								<StandardCard
									standard={standard}
									number={index + 1}
									adoption={data.adoption}
									repos={repos}
								/>
							</li>
						))}
					</ul>
				</>
			) : (
				<Empty>No standards in force yet.</Empty>
			)}
			<div className="space-y-3 border-t pt-4">
				{proposed.length > 0 && (
					<p
						className="text-muted-foreground text-sm"
						data-testid="standards-proposed"
					>
						{proposed.length === 1
							? `"${proposed[0].name}" waits on its card in ${proposed[0].proposedBy ? `${displayName(proposed[0].proposedBy)}'s room` : "an agent's room"}.`
							: `${proposed.length} proposed standards wait on their cards in the agents' rooms.`}
					</p>
				)}
				{adding ? (
					<div className="bg-card rounded-lg border p-4">
						<StandardForm onDone={() => setAdding(false)} />
					</div>
				) : (
					<Button
						variant="dashed-w-full"
						onClick={() => setAdding(true)}
						data-testid="standard-new"
					>
						New standard
					</Button>
				)}
				{retired.length > 0 && (
					<details data-testid="standards-retired">
						<summary className="text-muted-foreground cursor-pointer text-sm">
							Retired · {retired.length}
						</summary>
						<ul className="mt-2 space-y-3">
							{retired.map((standard) => (
								<li key={standard.id}>
									<StandardCard
										standard={standard}
										adoption={data.adoption}
										repos={repos}
									/>
								</li>
							))}
						</ul>
					</details>
				)}
			</div>
		</section>
	)
}

// A project's room's details: its repositories against each standard, and
// why any of them differs, beside the project's charter.
export function ProjectStandardsPanel({ project }: { project: ProjectType }) {
	const { data } = useSuspenseQuery(standardsQuery())
	const inForce = data.standards.filter((s) => s.status === 'in-force')
	const differs = inForce.flatMap((standard) =>
		project.repos.flatMap((repo) => {
			const row = adoptionOf(data.adoption, standard.id, repo)
			return row?.state === 'differs' ? [{ standard, row }] : []
		})
	)
	return (
		<Section title={`${project.name} and the fleet standards`}>
			<div className="@container space-y-3" data-testid="project-standards">
				<p className="text-muted-foreground text-sm">
					How each of {project.name}'s repositories stands on the standards you
					keep in the Ready Room's details. A run woken in this room reads them
					all.
				</p>
				{!project.repos.length ? (
					<Empty>Add a repository on the Projects page first.</Empty>
				) : inForce.length ? (
					<AdoptionMatrix
						standards={inForce}
						adoption={data.adoption}
						projects={[project]}
						grid={settledGrid(inForce, data.adoption, project.repos)}
					/>
				) : (
					<Empty>No standards in force yet.</Empty>
				)}
				{differs.length > 0 && (
					<div className="space-y-1">
						<h3 className="text-sm font-semibold">
							Where {project.name} differs
						</h3>
						<ul className="space-y-2 text-sm" data-testid="project-differs">
							{differs.map(({ standard, row }) => (
								<li key={`${standard.id}-${row.repo}`}>
									<DiffersLine standard={standard} row={row} />
								</li>
							))}
						</ul>
					</div>
				)}
			</div>
		</Section>
	)
}

function DiffersLine({
	standard,
	row,
}: {
	standard: StandardType
	row: AdoptionType
}) {
	const overdue = reviewOverdue(row, today())
	return (
		<p data-testid="differs-line" data-overdue={overdue || undefined}>
			<span className="font-medium">{standard.name}</span>
			<span className="text-muted-foreground"> on {row.repo}: </span>
			{row.note}{' '}
			{row.reviewAt && (
				<span
					className={cn(
						'whitespace-nowrap',
						overdue ? 'text-danger-700 font-medium' : 'text-muted-foreground'
					)}
				>
					{overdue
						? `Review overdue since ${row.reviewAt}`
						: `Review on ${row.reviewAt}`}
				</span>
			)}
		</p>
	)
}

// A row of segments, one per mark: primary when settled, pale when not.
// The numbers beside it say the same in words. A full strip stretches its
// segments to the width; a tiny one keeps them square until there are
// too many to fit, then thins them.
function Strip({
	marks,
	size = 'full',
}: {
	marks: Array<boolean>
	size?: 'full' | 'tiny'
}) {
	return (
		<div
			className={cn(
				'flex',
				size === 'full'
					? 'h-2.5 gap-1'
					: cn(
							'h-1.5 max-w-16 overflow-hidden',
							marks.length > 20 ? '' : marks.length > 10 ? 'gap-px' : 'gap-0.5'
						)
			)}
			aria-hidden
		>
			{marks.map((settled, index) => (
				<span
					// oxlint-disable-next-line no-array-index-key -- a segment is a position, not an item
					key={index}
					className={cn(
						size === 'full'
							? 'min-w-px flex-1 rounded-[2px]'
							: 'w-1.5 min-w-0 rounded-[1px]',
						settled ? 'bg-primary-700' : 'bg-neutral-200'
					)}
				/>
			))}
		</div>
	)
}

function Fraction({ of, children }: { of: number; children: ReactNode }) {
	return (
		<span className="text-muted-foreground text-xs tabular-nums">
			{children}/{of}
		</span>
	)
}

function NumberBadge({
	children,
	className,
}: {
	children: ReactNode
	className?: string
}) {
	return (
		<span
			className={cn(
				'inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold text-neutral-700 tabular-nums',
				className
			)}
		>
			{children}
		</span>
	)
}

// Repositories down the side, standards across the top. It scrolls sideways
// inside its card when the standards outgrow it, with the repository column
// pinned.
function AdoptionMatrix({
	standards,
	adoption,
	projects,
	grid,
}: {
	standards: Array<StandardType>
	adoption: Array<AdoptionType>
	projects: Array<ProjectType>
	// settledGrid of `standards` against every repository of `projects`.
	grid: Array<Array<boolean>>
}) {
	const day = today()
	const rows = projects.flatMap((project) => {
		const standing = standingLine(
			projectStanding(standards, adoption, project.repos, day)
		)
		return project.repos.map((repo, position) => ({
			project,
			repo,
			standing: position === 0 ? standing : undefined,
		}))
	})
	if (!rows.length) {
		return <Empty>No project lists a repository yet.</Empty>
	}
	const bare = projects.filter((project) => !project.repos.length)
	const pinned = 'bg-card sticky left-0 z-10 px-4 text-start'
	return (
		<div className="space-y-2">
			<div
				className="bg-card overflow-x-auto rounded-lg border"
				data-testid="standards-grid"
			>
				<table className="w-full border-collapse text-sm">
					<thead>
						<tr className="text-muted-foreground border-b text-xs">
							<th scope="col" className={cn(pinned, 'py-2 font-medium')}>
								Repository
							</th>
							{standards.map((standard, index) => (
								<th
									key={standard.id}
									scope="col"
									className="w-12 px-2 py-2"
									aria-label={`${index + 1}. ${standard.name}`}
									data-testid="standards-grid-column"
									data-id={standard.id}
								>
									<Tooltip>
										<TooltipTrigger
											aria-label={`${index + 1}. ${standard.name}: ${standard.rule}`}
											className="focus-visible:ring-ring rounded-full outline-none focus-visible:ring-2"
										>
											<NumberBadge>{index + 1}</NumberBadge>
										</TooltipTrigger>
										<TooltipContent className="max-w-xs">
											<p className="font-semibold">{standard.name}</p>
											<p className="text-muted-foreground text-xs">
												{standard.rule}
											</p>
										</TooltipContent>
									</Tooltip>
								</th>
							))}
							<th scope="col" className="px-4 py-2 text-end font-medium">
								Settled
							</th>
						</tr>
					</thead>
					<tbody>
						{rows.map(({ project, repo, standing }, column) => {
							const marks = grid.map((row) => row[column])
							return (
								<tr
									key={repo}
									className="border-b"
									data-testid="standards-grid-row"
									data-repo={repo}
								>
									<th scope="row" className={cn(pinned, 'py-1.5 font-normal')}>
										<RepoLabel
											project={project}
											repo={repo}
											standing={standing}
										/>
									</th>
									{standards.map((standard) => (
										<td key={standard.id} className="px-2 py-1.5 text-center">
											<AdoptionCell
												standard={standard}
												repo={repo}
												row={adoptionOf(adoption, standard.id, repo)}
												today={day}
											/>
										</td>
									))}
									<td
										className="px-4 py-1.5"
										data-testid="standards-grid-settled"
									>
										<div className="flex items-center justify-end gap-2">
											<Strip marks={marks} size="tiny" />
											<Fraction of={standards.length}>{count(marks)}</Fraction>
										</div>
									</td>
								</tr>
							)
						})}
						{bare.map((project) => (
							<tr
								key={project.key}
								className="text-muted-foreground border-b"
								data-testid="standards-grid-bare"
								data-key={project.key}
							>
								<th scope="row" className={cn(pinned, 'py-1.5 font-normal')}>
									<span className="font-semibold">{project.name}</span>
								</th>
								<td
									colSpan={standards.length + 1}
									className="px-2 py-1.5 text-xs"
								>
									No repository yet ·{' '}
									<Link
										to="/settings/projects/$key"
										params={{ key: project.key }}
										className="text-primary-foresoft underline-offset-2 hover:underline"
									>
										add one
									</Link>
								</td>
							</tr>
						))}
					</tbody>
					<tfoot>
						<tr>
							<th
								scope="row"
								className={cn(
									pinned,
									'text-muted-foreground py-2.5 text-xs font-medium'
								)}
							>
								Adopted by
							</th>
							{grid.map((marks, index) => (
								<td
									key={standards[index].id}
									className="px-2 py-2.5"
									data-testid="standards-grid-adopted"
								>
									<div className="flex flex-col items-center gap-1">
										<Strip marks={marks} size="tiny" />
										<Fraction of={rows.length}>{count(marks)}</Fraction>
									</div>
								</td>
							))}
							<td className="px-4 py-2.5 text-end font-semibold">
								<Fraction of={rows.length * standards.length}>
									{settledTotal(grid)}
								</Fraction>
							</td>
						</tr>
					</tfoot>
				</table>
			</div>
			<Legend />
		</div>
	)
}

// A project's first repository carries its name and standing. The rest
// carry the name invisibly where the card is wide, so they line up under
// the first.
function RepoLabel({
	project,
	repo,
	standing,
}: {
	project: ProjectType
	repo: string
	standing?: string
}) {
	return (
		<div className="flex flex-col @md:flex-row @md:items-baseline @md:gap-2">
			{standing !== undefined ? (
				<span
					className="max-w-40 truncate font-semibold @md:shrink-0"
					title={`${project.name}: ${standing}`}
					data-testid="standards-grid-project"
					data-key={project.key}
				>
					{project.name}
					<span className="sr-only">: {standing}</span>
				</span>
			) : (
				<span
					className="invisible hidden max-w-40 truncate font-semibold @md:block @md:shrink-0"
					aria-hidden
				>
					{project.name}
				</span>
			)}
			<span className="max-w-48 truncate font-mono text-xs" title={repo}>
				{repo}
			</span>
		</div>
	)
}

// Solid when settled, with a mark inside for delegated and differs so the
// three read apart without colour; a dashed ring when not yet.
function AdoptionMark({
	state,
	overdue = false,
}: {
	state: AdoptionStateType
	overdue?: boolean
}) {
	const Icon = overdue
		? CalendarClock
		: state === 'delegated'
			? ArrowUpRight
			: state === 'differs'
				? EqualNot
				: null
	return (
		<span
			className={cn(
				'inline-flex size-4 items-center justify-center rounded-full',
				state === 'not-yet'
					? 'border-2 border-dashed border-neutral-300'
					: 'bg-primary-700 text-paper',
				overdue && 'ring-danger-600 ring-offset-card ring-2 ring-offset-1'
			)}
			aria-hidden
		>
			{Icon && <Icon className="size-2.5" strokeWidth={3.5} />}
		</span>
	)
}

function Legend() {
	return (
		<p
			className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
			data-testid="standards-legend"
		>
			{states.map((state) => (
				<span key={state} className="inline-flex items-center gap-1.5">
					<AdoptionMark state={state} />
					{adoptionLabels[state]}
				</span>
			))}
			<span>Select a cell to change it.</span>
		</p>
	)
}

function AdoptionCell({
	standard,
	repo,
	row,
	today: day,
}: {
	standard: StandardType
	repo: string
	row: AdoptionType | null
	today: string
}) {
	const [open, setOpen] = useState(false)
	const state = row?.state ?? 'not-yet'
	const overdue = reviewOverdue(row, day)
	const label = `${adoptionLabels[state]}${overdue ? ', review overdue' : ''}`
	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				title={row?.note ? `${label}: ${row.note}` : label}
				aria-label={`${standard.name} on ${repo}: ${label}. Change it`}
				className="hover:bg-muted focus-visible:ring-ring inline-flex rounded-full p-1 outline-none focus-visible:ring-2"
				data-testid="adoption-cell"
				data-standard={standard.id}
				data-repo={repo}
				data-state={state}
				data-overdue={overdue || undefined}
			>
				<AdoptionMark state={state} overdue={overdue} />
			</button>
			{open && (
				<AdoptionDialog
					standard={standard}
					repo={repo}
					row={row}
					onClose={() => setOpen(false)}
				/>
			)}
		</>
	)
}

const noteLabels: Record<AdoptionStateType, string> = {
	meets: 'Note (optional)',
	delegated: 'Delegated to',
	differs: 'Why it differs',
	'not-yet': 'What is left, or the issue that tracks it (optional)',
}

function AdoptionDialog({
	standard,
	repo,
	row,
	onClose,
}: {
	standard: StandardType
	repo: string
	row: AdoptionType | null
	onClose: () => void
}) {
	const save = useSetAdoption(standard.id)
	const [state, setState] = useState<AdoptionStateType>(row?.state ?? 'not-yet')
	const [note, setNote] = useState(row?.note ?? '')
	const [reviewAt, setReviewAt] = useState(row?.reviewAt ?? '')
	const submit = (event: FormEvent) => {
		event.preventDefault()
		if ((state === 'delegated' || state === 'differs') && !note.trim()) {
			toastError(
				state === 'delegated'
					? 'Say what it is delegated to.'
					: 'Say why it differs.'
			)
			return
		}
		save.mutate(
			{
				repo,
				state,
				note: note.trim(),
				reviewAt: state === 'differs' ? reviewAt || null : null,
			},
			{ onSuccess: onClose, onError: (error) => toastError(error.message) }
		)
	}
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="max-w-md" data-testid="adoption-dialog">
				<DialogHeader>
					<DialogTitle>
						{standard.name} on {repo}
					</DialogTitle>
					<DialogDescription>{standard.rule}</DialogDescription>
				</DialogHeader>
				<form onSubmit={submit} className="space-y-4">
					<fieldset className="flex flex-wrap gap-1">
						<legend className="sr-only">Where {repo} stands</legend>
						{states.map((option) => (
							<Button
								key={option}
								type="button"
								size="sm"
								variant={state === option ? 'default' : 'neutral'}
								aria-pressed={state === option}
								onClick={() => setState(option)}
								data-testid="adoption-state"
								data-key={option}
							>
								{adoptionLabels[option]}
							</Button>
						))}
					</fieldset>
					<div className="space-y-1">
						<Label htmlFor="adoption-note">{noteLabels[state]}</Label>
						<Input
							id="adoption-note"
							value={note}
							onChange={(event) => setNote(event.target.value)}
							maxLength={ADOPTION_NOTE_MAX}
							required={state === 'delegated' || state === 'differs'}
							placeholder={
								state === 'delegated' ? 'The org-wide workflow in .github' : ''
							}
							data-testid="adoption-note"
						/>
					</div>
					{state === 'differs' && (
						<div className="space-y-1">
							<Label htmlFor="adoption-review">Review on</Label>
							<Input
								id="adoption-review"
								type="date"
								value={reviewAt}
								onChange={(event) => setReviewAt(event.target.value)}
								required
								data-testid="adoption-review"
							/>
							<p className="text-muted-foreground text-xs">
								Your sign-off: only you can record that a repository differs.
								The crew reads why, and the day you will look again.
							</p>
						</div>
					)}
					{row && (
						<p
							className="text-muted-foreground text-xs"
							data-testid="adoption-by"
						>
							Set by {row.byName}, {dayLabel(row.at)}
						</p>
					)}
					<div className="flex justify-end gap-2">
						<Button type="button" variant="ghost" onClick={onClose}>
							Cancel
						</Button>
						<Button
							type="submit"
							disabled={save.isPending}
							data-testid="adoption-save"
						>
							Save
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	)
}

const parts = [
	{ key: 'detect', label: 'Detection' },
	{ key: 'templates', label: 'Templates' },
	{ key: 'notes', label: 'Notes' },
] as const
type PartKey = (typeof parts)[number]['key']

// A standard in force has its number from the matrix; a retired one has
// none, and sits quieter.
function StandardCard({
	standard,
	number,
	adoption,
	repos,
}: {
	standard: StandardType
	number?: number
	adoption: Array<AdoptionType>
	repos: Array<string>
}) {
	const [editing, setEditing] = useState(false)
	const [shown, setShown] = useState<Array<PartKey>>([])
	const edit = useEditStandard(standard.id)
	const sweep = useSweep(standard.id)
	const marks = settledRow(standard, adoption, repos)
	const toSweep = repos.filter((repo) =>
		untouched(adoptionOf(adoption, standard.id, repo))
	)
	const retired = standard.status === 'retired'
	const toggle = (part: PartKey) =>
		setShown((prev) =>
			prev.includes(part) ? prev.filter((key) => key !== part) : [...prev, part]
		)
	if (editing) {
		return (
			<div className="bg-card rounded-lg border p-4">
				<StandardForm standard={standard} onDone={() => setEditing(false)} />
			</div>
		)
	}
	return (
		<article
			className={cn(
				'flex gap-3 rounded-lg border p-4 text-sm',
				retired ? 'bg-muted/50' : 'bg-card'
			)}
			data-testid="standard-card"
			data-id={standard.id}
			data-status={standard.status}
		>
			{number !== undefined && <NumberBadge>{number}</NumberBadge>}
			<div className="flex min-w-0 flex-1 flex-col gap-3 @lg:flex-row @lg:items-start">
				<div className="min-w-0 flex-1 space-y-1">
					<h3 className="flex items-baseline gap-2 font-semibold">
						{standard.name}
						{retired && (
							<span className="text-muted-foreground rounded-full border px-2 text-xs font-normal">
								Retired
							</span>
						)}
					</h3>
					<p className="whitespace-pre-wrap">{standard.rule}</p>
					<div
						className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs"
						data-testid="standard-summary"
					>
						{repos.length ? (
							<>
								<Strip marks={marks} size="tiny" />
								<span>
									<Fraction of={repos.length}>{count(marks)}</Fraction> adopted
								</span>
							</>
						) : (
							<span>No repositories yet</span>
						)}
						{standard.sweep && (
							<span>
								Sweep asked of {displayName(standard.sweep.agent)}{' '}
								{dayLabel(standard.sweep.at).toLowerCase()}
							</span>
						)}
						{standard.proposedBy && (
							<span>Proposed by {displayName(standard.proposedBy)}</span>
						)}
						<span className="inline-flex items-center gap-1">
							{parts.map((part, index) => (
								<span key={part.key} className="inline-flex items-center gap-1">
									{index > 0 && <span aria-hidden>·</span>}
									<button
										type="button"
										aria-expanded={shown.includes(part.key)}
										onClick={() => toggle(part.key)}
										className="text-primary-foresoft underline-offset-2 hover:underline aria-expanded:underline"
										data-testid="standard-part-toggle"
										data-key={part.key}
									>
										{part.label}
									</button>
								</span>
							))}
							<ChevronRight
								aria-hidden
								className={cn(
									'text-primary-foresoft size-3 transition-transform',
									shown.length && 'rotate-90'
								)}
							/>
						</span>
					</div>
					{shown.length > 0 && (
						<div className="space-y-3 pt-2">
							{shown.includes('detect') && (
								<Field
									title="How to detect the old pattern"
									text={standard.detect}
								/>
							)}
							{shown.includes('templates') && (
								<>
									<Field title="Minimal template" text={standard.minimal} />
									<Field title="Fuller template" text={standard.fuller} />
								</>
							)}
							{shown.includes('notes') && (
								<Field title="Notes from adopting it" text={standard.notes} />
							)}
						</div>
					)}
				</div>
				<div className="flex shrink-0 flex-col items-start gap-1 @lg:items-end">
					{retired ? (
						<Button
							size="sm"
							variant="soft"
							disabled={edit.isPending}
							onClick={() =>
								edit.mutate(
									{ ...editable(standard), status: 'in-force' },
									{ onError: (error) => toastError(error.message) }
								)
							}
							data-testid="standard-restore"
						>
							Put back in force
						</Button>
					) : (
						sweepers.map((agent) => (
							<Button
								key={agent}
								disabled={sweep.isPending || !toSweep.length}
								title={
									toSweep.length
										? undefined
										: 'Every repository is settled or started on already'
								}
								onClick={() =>
									sweep.mutate(agent, {
										onError: (error) => toastError(error.message),
									})
								}
								data-testid="standard-sweep"
								data-key={agent}
							>
								Ask {displayName(agent)} to sweep
							</Button>
						))
					)}
					<button
						type="button"
						onClick={() => setEditing(true)}
						className="text-primary-foresoft px-1 text-sm underline-offset-2 hover:underline"
						data-testid="standard-edit"
					>
						Edit
					</button>
				</div>
			</div>
		</article>
	)
}

const editable = (standard: StandardType) => ({
	name: standard.name,
	rule: standard.rule,
	minimal: standard.minimal,
	fuller: standard.fuller,
	detect: standard.detect,
})

function Field({ title, text }: { title: string; text: string }) {
	return (
		<div className="space-y-1">
			<h4 className="text-xs font-semibold">{title}</h4>
			{text ? (
				<pre className="bg-muted/50 rounded p-2 font-mono text-xs whitespace-pre-wrap">
					{text}
				</pre>
			) : (
				<p className="text-muted-foreground text-xs">None written.</p>
			)}
		</div>
	)
}

function StandardForm({
	standard,
	onDone,
}: {
	standard?: StandardType
	onDone: () => void
}) {
	const add = useAddStandard()
	const edit = useEditStandard(standard?.id ?? 0)
	const [fields, setFields] = useState({
		name: standard?.name ?? '',
		rule: standard?.rule ?? '',
		detect: standard?.detect ?? '',
		minimal: standard?.minimal ?? '',
		fuller: standard?.fuller ?? '',
		notes: standard?.notes ?? '',
	})
	const [openedNotes] = useState(standard?.notes ?? '')
	const set = (field: keyof typeof fields) => (value: string) =>
		setFields((prev) => ({ ...prev, [field]: value }))
	const pending = add.isPending || edit.isPending
	const submit = (event: FormEvent) => {
		event.preventDefault()
		const done = {
			onSuccess: onDone,
			onError: (error: Error) => toastError(error.message),
		}
		if (standard) {
			const { notes, ...rest } = fields
			edit.mutate(
				{
					...rest,
					// Unchanged notes stay out, so notes an agent wrote while this
					// form was open survive the save.
					...(notes === openedNotes ? {} : { notes }),
					status: standard.status === 'retired' ? 'retired' : 'in-force',
				},
				done
			)
		} else {
			const { notes: _, ...input } = fields
			add.mutate(input, done)
		}
	}
	const id = (field: string) => `standard-${standard?.id ?? 'new'}-${field}`
	return (
		<form onSubmit={submit} className="space-y-3" data-testid="standard-form">
			<div className="space-y-1">
				<Label htmlFor={id('name')}>Name</Label>
				<Input
					id={id('name')}
					value={fields.name}
					onChange={(event) => set('name')(event.target.value)}
					maxLength={STANDARD_NAME_MAX}
					required
					placeholder="ship-pr"
					data-testid="standard-name"
				/>
			</div>
			<TextField
				id={id('rule')}
				label="The rule"
				value={fields.rule}
				onChange={set('rule')}
				max={STANDARD_RULE_MAX}
				rows={2}
				required
				placeholder="Every repository has a /ship-pr skill that runs the checks and opens the pull request."
				testId="standard-rule"
			/>
			<TextField
				id={id('detect')}
				label="How to detect the old pattern"
				value={fields.detect}
				onChange={set('detect')}
				max={STANDARD_DETECT_MAX}
				rows={2}
				placeholder="A path, a grep, or a thing to look for"
				testId="standard-detect"
			/>
			<TextField
				id={id('minimal')}
				label="Minimal template (Markdown)"
				value={fields.minimal}
				onChange={set('minimal')}
				max={STANDARD_TEMPLATE_MAX}
				rows={4}
				mono
				testId="standard-minimal"
			/>
			<TextField
				id={id('fuller')}
				label="Fuller template (Markdown)"
				value={fields.fuller}
				onChange={set('fuller')}
				max={STANDARD_TEMPLATE_MAX}
				rows={4}
				mono
				testId="standard-fuller"
			/>
			{standard && (
				<TextField
					id={id('notes')}
					label="Notes from adopting it"
					value={fields.notes}
					onChange={set('notes')}
					max={STANDARD_NOTES_MAX}
					rows={3}
					testId="standard-notes"
				/>
			)}
			<div className="flex justify-end gap-2">
				{standard?.status === 'in-force' && (
					<Button
						type="button"
						variant="ghost"
						className="me-auto"
						disabled={pending}
						onClick={() =>
							edit.mutate(
								{ ...editable(standard), status: 'retired' },
								{
									onSuccess: onDone,
									onError: (error) => toastError(error.message),
								}
							)
						}
						data-testid="standard-retire"
					>
						Retire
					</Button>
				)}
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button type="submit" disabled={pending} data-testid="standard-save">
					Save
				</Button>
			</div>
		</form>
	)
}

function TextField({
	id,
	label,
	value,
	onChange,
	max,
	rows,
	required = false,
	mono = false,
	placeholder,
	testId,
}: {
	id: string
	label: string
	value: string
	onChange: (value: string) => void
	max: number
	rows: number
	required?: boolean
	mono?: boolean
	placeholder?: string
	testId: string
}) {
	return (
		<div className="space-y-1">
			<Label htmlFor={id}>{label}</Label>
			<Textarea
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				maxLength={max}
				rows={rows}
				required={required}
				placeholder={placeholder}
				className={cn(mono && 'font-mono text-xs')}
				data-testid={testId}
			/>
		</div>
	)
}
