import type { ReactNode } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import {
	crew,
	crewKeys,
	displayName,
	projectPlace,
	type CrewKey,
	type MemoryType,
} from '../../../shared/crew'
import {
	charterOwnerName,
	CREW_CHARTER,
	type KeptType,
} from '../../../shared/kept'
import { workspaceQuery } from '@/lib/crew'
import { keptQuery } from '@/lib/kept'
import { projectsQuery } from '@/lib/projects'
import { AgentAvatar } from '@/components/crew/crew-parts'
import {
	OwnerFilter,
	PickerRow,
	SearchFilter,
} from '@/components/crew/settings-picker'
import { CharacterEditor } from '@/components/crew/character-editor'
import { parkedQuery } from '@/lib/rituals'
import { ParkedList } from '@/components/crew/parked-list'
import {
	KeptList,
	type KeptRow,
	type MoveTarget,
} from '@/components/crew/kept-list'

const kinds = [
	{ key: 'memory', label: 'Memories' },
	{ key: 'todo', label: 'To-dos' },
	{ key: 'open-item', label: 'Open items' },
	{ key: 'charter', label: 'Charters' },
	{ key: 'character', label: 'Characters' },
	{ key: 'parked', label: 'Parked' },
] as const
type Kind = (typeof kinds)[number]['key']

const memoryKinds = [
	{ key: 'fact', label: 'Facts' },
	{ key: 'style', label: 'Writing style' },
	{ key: 'playbook', label: "Data's playbook" },
] as const
type MemoryFilter = (typeof memoryKinds)[number]['key']

type SettingsSearch = {
	kind?: Kind
	// An agent, a charter's owner or a room, depending on the kind.
	owner?: string
	q?: string
	memory?: MemoryFilter
}

const oneOf = <T extends string>(
	value: unknown,
	options: ReadonlyArray<{ key: T }>
) => options.find((option) => option.key === value)?.key

export const Route = createFileRoute('/_admin/settings/memories')({
	validateSearch: (search: Record<string, unknown>): SettingsSearch => ({
		kind: oneOf(search.kind, kinds),
		owner: typeof search.owner === 'string' ? search.owner : undefined,
		q: typeof search.q === 'string' && search.q ? search.q : undefined,
		memory: oneOf(search.memory, memoryKinds),
	}),
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(keptQuery()),
			context.queryClient.ensureQueryData(projectsQuery()),
			context.queryClient.ensureQueryData(parkedQuery()),
		]),
	component: MemoriesTab,
})

// Everything the crew keeps, whoever it belongs to, one kind at a time, to
// tidy or move in bulk.
function MemoriesTab() {
	const search = Route.useSearch()
	const kind = search.kind ?? 'memory'
	const navigate = useNavigate({ from: Route.fullPath })
	const setSearch = (change: Partial<SettingsSearch>) =>
		void navigate({
			search: (prev) => ({ ...prev, ...change }),
			replace: true,
		})
	const { data: kept } = useSuspenseQuery(keptQuery())
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const { data: parked } = useSuspenseQuery(parkedQuery())
	const waiting = parked.filter((item) => item.state === 'waiting').length
	const projectName = (key: string) =>
		projects.find((project) => project.key === key)?.name
	const owners = ownersFor(kind, projects)

	return (
		<div className="max-w-3xl space-y-5">
			<PickerRow label="What to show">
				{kinds.map((option) => (
					<Link
						key={option.key}
						from={Route.fullPath}
						search={{ kind: option.key }}
						replace
						className={cn(
							'shrink-0 rounded-full border px-3 py-1 text-sm whitespace-nowrap hover:bg-neutral-100',
							option.key === kind &&
								'border-neutral-900 bg-neutral-900 text-paper hover:bg-neutral-800'
						)}
						aria-current={option.key === kind ? 'page' : undefined}
						data-testid="settings-kind"
						data-key={option.key}
					>
						{option.label}
						<span className="ms-1 opacity-70">
							{countOf(option.key, kept, waiting)}
						</span>
					</Link>
				))}
			</PickerRow>
			<div className="flex flex-wrap gap-2">
				<OwnerFilter
					value={search.owner}
					options={owners}
					onChange={(owner) => setSearch({ owner })}
				/>
				{kind !== 'character' && kind !== 'parked' && (
					<SearchFilter value={search.q} onChange={(q) => setSearch({ q })} />
				)}
			</div>
			{kind === 'memory' && (
				<div className="flex flex-wrap gap-1 text-sm">
					{[{ key: undefined, label: 'All' }, ...memoryKinds].map((option) => (
						<button
							key={option.label}
							type="button"
							onClick={() => setSearch({ memory: option.key })}
							className={cn(
								'rounded-full px-3 py-0.5 hover:bg-neutral-100',
								search.memory === option.key && 'bg-neutral-200'
							)}
							aria-pressed={search.memory === option.key}
							data-testid="settings-memory-kind"
							data-key={option.key ?? 'all'}
						>
							{option.label}
						</button>
					))}
				</div>
			)}
			<div>
				{kind === 'character' ? (
					<CharacterList owner={search.owner} />
				) : kind === 'parked' ? (
					<ParkedList key={search.owner} project={search.owner} />
				) : (
					<KeptList
						key={kind}
						rows={filtered(rowsOf(kind, kept, projectName), search)}
						targets={targetsFor(kind, projects)}
						empty={
							search.q || search.owner || search.memory
								? 'Nothing matches.'
								: 'Nothing kept yet.'
						}
					/>
				)}
			</div>
		</div>
	)
}

function countOf(kind: Kind, kept: KeptType, waiting: number) {
	if (kind === 'parked') return waiting
	if (kind === 'memory') return kept.memory.length
	if (kind === 'todo') return kept.todos.length
	if (kind === 'open-item') return kept.openItems.length
	if (kind === 'charter') return kept.charter.length + kept.knowledge.length
	return null
}

type Projects = Array<{ key: string; name: string }>

const agentOptions = (label: (agent: CrewKey) => string) =>
	crewKeys.map((agent) => ({ value: agent, label: label(agent) }))

const charterOwners = (projects: Projects): Array<MoveTarget> => [
	{ value: CREW_CHARTER, label: charterOwnerName(CREW_CHARTER) },
	...projects.map((project) => ({
		value: projectPlace(project.key),
		label: `${project.name}'s rules`,
	})),
	...agentOptions((agent) => charterOwnerName(agent)),
]

function ownersFor(kind: Kind, projects: Projects): Array<MoveTarget> {
	const all = { value: '', label: 'Everyone' }
	if (kind === 'charter') {
		return [{ value: '', label: 'Every charter' }, ...charterOwners(projects)]
	}
	if (kind === 'parked') {
		return [
			{ value: '', label: 'Every project' },
			...projects.map((project) => ({
				value: project.key,
				label: project.name,
			})),
		]
	}
	return [all, ...agentOptions(displayName)]
}

const targetsFor = (kind: Kind, projects: Projects) =>
	kind === 'charter' ? charterOwners(projects) : agentOptions(displayName)

function memoryLabel(memory: MemoryType) {
	if (memory.kind === 'style') return 'Writing style'
	if (memory.kind === 'chart') return 'Playbook: charts'
	if (memory.kind === 'metric') {
		return `Playbook: ${memory.domain ?? 'General'} metric`
	}
	return 'Memory'
}

const capitalized = (text: string) => text[0].toUpperCase() + text.slice(1)

function rowsOf(
	kind: Kind,
	kept: KeptType,
	projectName: (key: string) => string | undefined
): Array<KeptRow> {
	if (kind === 'memory') {
		return kept.memory.map((memory) => ({
			ref: { type: 'memory', id: memory.id },
			owner: memory.agent,
			ownerName: displayName(memory.agent),
			label: memoryLabel(memory),
			text: memory.text,
			at: memory.at,
			memoryKind: memory.kind,
		}))
	}
	if (kind === 'todo') {
		return kept.todos.map((todo) => ({
			ref: { type: 'todo', id: todo.id },
			owner: todo.agent,
			ownerName: displayName(todo.agent),
			label: todo.done ? 'Done' : 'To-do',
			text: todo.text,
			at: todo.doneAt ?? todo.at,
			done: todo.done,
			note: todo.note,
		}))
	}
	if (kind === 'open-item') {
		return kept.openItems.map((item) => ({
			ref: { type: 'open-item', id: item.id },
			owner: item.agent,
			ownerName: displayName(item.agent),
			label: item.tag ? `Open item · ${item.tag}` : 'Open item',
			text: item.title,
			at: item.at,
		}))
	}
	return [
		...kept.knowledge.map(
			(entry): KeptRow => ({
				ref: { type: 'knowledge', id: entry.id },
				owner: CREW_CHARTER,
				ownerName: charterOwnerName(CREW_CHARTER),
				label: 'Crew',
				text: entry.text,
				at: entry.at,
			})
		),
		...kept.charter.map(
			(entry): KeptRow => ({
				ref: { type: 'charter', id: entry.id },
				owner: entry.owner,
				ownerName: charterOwnerName(entry.owner, projectName),
				label: capitalized(entry.kind),
				text: entry.text,
				at: entry.keptAt ?? entry.at,
			})
		),
	]
}

const PLAYBOOK: ReadonlySet<string> = new Set(['metric', 'chart'])

function filtered(rows: Array<KeptRow>, search: SettingsSearch) {
	const q = search.q?.toLowerCase()
	return rows.filter(
		(row) =>
			(!search.owner || row.owner === search.owner) &&
			(!search.memory ||
				(search.memory === 'playbook'
					? PLAYBOOK.has(row.memoryKind ?? '')
					: row.memoryKind === search.memory)) &&
			(!q ||
				`${row.text} ${row.ownerName} ${row.label}`.toLowerCase().includes(q))
	)
}

function CharacterList({ owner }: { owner?: string }) {
	const agents = crewKeys.filter((agent) => !owner || agent === owner)
	return (
		<ul className="space-y-3">
			{agents.map((agent) => (
				<li
					key={agent}
					className="bg-card rounded border p-3"
					data-testid="settings-character"
					data-key={agent}
				>
					<AgentCharacter agent={agent} />
				</li>
			))}
		</ul>
	)
}

function AgentCharacter({ agent }: { agent: CrewKey }): ReactNode {
	const { data: workspace } = useQuery(workspaceQuery(agent))
	return (
		<div className="flex items-start gap-3">
			<AgentAvatar agent={agent} />
			<div className="min-w-0 flex-1">
				<p className="text-sm font-semibold">
					{displayName(agent)}
					<span className="text-muted-foreground font-normal">
						{' '}
						· {crew[agent].title}
					</span>
				</p>
				{!workspace ? null : workspace.character ? (
					<CharacterEditor agent={agent} character={workspace.character} />
				) : (
					<p className="text-muted-foreground text-sm">Has not started yet.</p>
				)}
			</div>
		</div>
	)
}
