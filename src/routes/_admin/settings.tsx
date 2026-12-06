import type { ReactNode } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Download, FileText, FolderGit2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
	crew,
	crewKeys,
	displayName,
	documentRoomName,
	projectPlace,
	READY_ROOM,
	roomKeys,
	roomNames,
	type CrewKey,
	type MemoryType,
} from '../../../shared/crew'
import {
	charterOwnerName,
	CREW_CHARTER,
	type KeptType,
} from '../../../shared/kept'
import { documentsQuery, workspaceQuery } from '@/lib/crew'
import { documentStatus } from '@/lib/documents'
import { keptQuery } from '@/lib/kept'
import { projectsQuery } from '@/lib/projects'
import { standardsQuery } from '@/lib/standards'
import { MobileSidebarButton } from '@/components/crew/crew-sidebar'
import { AgentAvatar } from '@/components/crew/crew-parts'
import { CharacterEditor } from '@/components/crew/character-editor'
import { StandardsPanel } from '@/components/crew/standards-panel'
import { HandbookPanel } from '@/components/crew/handbook-panel'
import { DocumentLink } from '@/components/crew/document-link'
import { handbookQuery } from '@/lib/handbook'
import { parkedQuery, ritualsQuery } from '@/lib/rituals'
import { ParkedList } from '@/components/crew/parked-list'
import { RitualList } from '@/components/crew/rituals-panel'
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
	{ key: 'document', label: 'Documents' },
	{ key: 'handbook', label: 'Handbook' },
	{ key: 'character', label: 'Characters' },
	{ key: 'ritual', label: 'Rituals' },
	{ key: 'parked', label: 'Parked' },
	{ key: 'standard', label: 'Standards' },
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

export const Route = createFileRoute('/_admin/settings')({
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
			context.queryClient.ensureQueryData(standardsQuery()),
			context.queryClient.ensureQueryData(ritualsQuery()),
			context.queryClient.ensureQueryData(parkedQuery()),
			context.queryClient.ensureQueryData(handbookQuery()),
		]),
	component: SettingsPage,
})

function SettingsPage() {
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
		<div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-6">
			<div className="flex items-end gap-4">
				<MobileSidebarButton />
				<div>
					<h1 className="text-2xl font-semibold">Settings</h1>
					<p className="text-muted-foreground text-sm">
						Everything the crew keeps, for every agent and every room. Select
						several to move or delete them at once.
					</p>
				</div>
			</div>
			<div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
				<Link
					to="/projects"
					className="text-muted-foreground hover:text-foreground flex items-center gap-1"
					data-testid="settings-projects-link"
				>
					<FolderGit2 className="size-4" /> Projects
				</Link>
				<a
					href="/api/crew/export"
					download
					className="text-muted-foreground hover:text-foreground flex items-center gap-1"
					data-testid="settings-export-link"
				>
					<Download className="size-4" /> Download everything as YAML
				</a>
			</div>
			<nav
				aria-label="What to show"
				className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1"
			>
				{kinds.map((option) => (
					<Link
						key={option.key}
						from={Route.fullPath}
						search={{ kind: option.key }}
						replace
						className={cn(
							'shrink-0 rounded-full border px-3 py-1 text-sm whitespace-nowrap hover:bg-neutral-100',
							option.key === kind &&
								'border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-800'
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
			</nav>
			<div
				className={cn(
					'flex flex-wrap gap-2',
					(kind === 'standard' || kind === 'handbook') && 'hidden'
				)}
			>
				<Select
					value={search.owner ?? ''}
					onValueChange={(value) =>
						setSearch({ owner: (value as string) || undefined })
					}
					items={owners}
				>
					<SelectTrigger
						className="h-9 w-full border sm:w-56"
						aria-label="Whose"
						data-testid="settings-owner"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{owners.map((owner) => (
							<SelectItem key={owner.value} value={owner.value}>
								{owner.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{kind !== 'character' && kind !== 'ritual' && kind !== 'parked' && (
					<Input
						type="search"
						value={search.q ?? ''}
						onChange={(event) =>
							setSearch({ q: event.target.value || undefined })
						}
						placeholder="Search"
						aria-label="Search"
						className="h-9 min-w-40 flex-1"
						data-testid="settings-search"
					/>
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
			<div className="pb-6">
				{kind === 'standard' ? (
					<StandardsPanel />
				) : kind === 'handbook' ? (
					<HandbookPanel />
				) : kind === 'document' ? (
					<DocumentList owner={search.owner} q={search.q} />
				) : kind === 'character' ? (
					<CharacterList owner={search.owner} />
				) : kind === 'ritual' ? (
					<SettingsRituals owner={search.owner} />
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
	if (kind === 'document') {
		return [
			{ value: '', label: 'Every room' },
			...roomKeys.map((room) => ({ value: room, label: roomNames[room] })),
			{ value: READY_ROOM, label: documentRoomName(READY_ROOM) },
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

function DocumentList({ owner, q }: { owner?: string; q?: string }) {
	const { data: documents } = useSuspenseQuery(documentsQuery())
	const shown = documents.filter(
		(doc) =>
			(!owner || doc.room === owner) &&
			(!q || doc.name.toLowerCase().includes(q.toLowerCase()))
	)
	if (!shown.length) {
		return (
			<p className="text-muted-foreground text-sm">
				{owner || q ? 'Nothing matches.' : 'No documents yet.'}
			</p>
		)
	}
	return (
		<ul className="space-y-2" data-testid="settings-documents">
			{shown.map((doc) => (
				<li key={doc.id}>
					<DocumentLink
						doc={doc.id}
						className="bg-card flex items-start gap-3 rounded border p-3 hover:bg-neutral-50"
						data-testid="settings-document"
						data-key={doc.id}
					>
						<FileText className="text-muted-foreground mt-0.5 size-4 shrink-0" />
						<span className="min-w-0 text-sm">
							<span className="font-semibold">{doc.name}</span>
							<span className="text-muted-foreground block text-xs">
								{documentRoomName(doc.room)} · {documentStatus(doc)}
							</span>
						</span>
					</DocumentLink>
				</li>
			))}
		</ul>
	)
}

function SettingsRituals({ owner }: { owner?: string }) {
	const { data: rituals } = useSuspenseQuery(ritualsQuery())
	return (
		<RitualList
			rituals={rituals.filter((ritual) => !owner || ritual.agent === owner)}
		/>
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
