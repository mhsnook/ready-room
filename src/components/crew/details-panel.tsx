import { cn } from '@/lib/utils'
import { Suspense, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { CheckCheck, ExternalLink, FileText, Maximize2 } from 'lucide-react'
import { Loader } from '@/components/ui/loader'
import { buttonVariants } from '@/components/ui/button'
import { IconTip } from '@/components/ui/tooltip'
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from '@/components/ui/accordion'
import { useIsMobile } from '@/hooks/use-mobile'
import {
	crew,
	displayName,
	type CrewKey,
	type DocumentSummaryType,
	type OpenItemType,
	projectPlace,
	type ProjectType,
} from '../../../shared/crew'
import {
	documentsQuery,
	inOwnRoom,
	isWorkingIn,
	roomQuery,
	useCloseOpenItem,
	useEditOpenItem,
	workspaceQuery,
} from '@/lib/crew'
import { CREW, roomDocuments, type DetailsRoom } from '@/lib/documents'
import { dayLabel } from '@/lib/format'
import { CharacterEditor } from './character-editor'
import {
	BriefNow,
	CharterPanel,
	OpenWorkCap,
	ProjectRulesPanel,
	TimeZoneSetting,
} from './charter-panel'
import { CrewCharterSection } from './common-knowledge-panel'
import { DocumentLink } from './document-link'
import { FocusPanel, ProjectFocusPanel } from './focus-panel'
import { HandbookPanel } from './handbook-panel'
import { ProjectStandardsPanel, StandardsPanel } from './standards-panel'
import { AgentAvatar, ChangeCard, RoomCard } from './crew-parts'
import { EditableEntry } from './editable-entry'
import { GithubLogSection, GithubLogsByProject } from './github-log'
import { MemoryList } from './memory-list'
import { OverviewSection } from './overview-panel'
import { dataReadersQuery } from '@/lib/project-data'
import { hasActivity } from '../../../shared/project-data'
import { ProjectDataForm } from '@/components/project-data-form'
import { ProjectForm } from '@/components/project-form'
import { PainterStyles } from './painter-styles'
import { ParkedList } from './parked-list'
import { AgentRituals } from './rituals-panel'
import { Empty, Section, TodoList } from './workspace-parts'
import { SidePanel, useSidePanel } from './side-panel'

export type DetailsSection = {
	key: string
	title: string
	content: ReactNode
	// On Settings, across both columns at a wider reading width.
	wide?: boolean
}

const roomTitle = (room: DetailsRoom, project: ProjectType | null) =>
	project ? project.name : room === CREW ? 'the Ready Room' : displayName(room)

// What a room is about, for its details beside the timeline and for its page
// on Settings. An agent's room: its documents, with the Situation Report
// pinned first since every agent reads it, its charter, the agent's profile,
// to-dos, what is open with the admin and memory, then the room's own
// settings. The Ready Room: the Situation Report, the handbook, the focus,
// the crew's charter and the standards. A project's room: the project, its
// charter, and its activity when the activity queries fit its database.
// A project's page on Settings edits the project in place, and holds its
// database reader, both of which the room's details leave to the Projects
// page.
export function useDetailsSections(
	room: DetailsRoom,
	project: ProjectType | null = null,
	{ page = false } = {}
): Array<DetailsSection> {
	const { data: all } = useSuspenseQuery(documentsQuery())
	const documents = roomDocuments(room, all)
	const { data: readers } = useQuery(dataReadersQuery())

	const loading = <Loader className="mx-auto my-6 opacity-50" />
	const documentsSection = {
		key: 'documents',
		title: 'Documents',
		content: <DocumentList documents={documents} />,
	}
	return project
		? [
				{
					key: 'project',
					title: project.name,
					content: page ? (
						<ProjectForm project={project} />
					) : (
						<ProjectFacts project={project} />
					),
				},
				{
					key: 'focus',
					title: 'Focus',
					content: (
						<Suspense fallback={loading}>
							<ProjectFocusPanel project={project} />
						</Suspense>
					),
				},
				{
					key: 'project-rules',
					title: `${project.name}'s charter`,
					content: (
						<Suspense fallback={loading}>
							<ProjectRulesPanel project={project} />
						</Suspense>
					),
				},
				{
					key: 'standards',
					title: 'Fleet standards',
					content: (
						<Suspense fallback={loading}>
							<ProjectStandardsPanel project={project} />
						</Suspense>
					),
				},
				{
					key: 'parked',
					title: 'Parked',
					content: (
						<Suspense fallback={loading}>
							<Section title="Parked">
								<ParkedList project={project.key} />
							</Section>
						</Suspense>
					),
				},
				...(project.repos.length
					? [
							{
								key: 'github',
								title: 'GitHub',
								content: (
									<Suspense fallback={loading}>
										<GithubLogSection project={project} />
									</Suspense>
								),
							},
						]
					: []),
				...(hasActivity(
					readers?.readers.find((reader) => reader.project === project.key)
				)
					? [
							{
								key: 'overview',
								title: 'Overview',
								content: <OverviewSection project={project.key} />,
							},
						]
					: []),
				...(page
					? [
							{
								key: 'reader',
								title: 'Database reader',
								content: (
									<Suspense fallback={loading}>
										<ProjectDataForm project={project} />
									</Suspense>
								),
							},
						]
					: []),
			]
		: room === CREW
			? [
					documentsSection,
					{
						key: 'handbook',
						title: 'Handbook',
						content: (
							<Suspense fallback={loading}>
								<HandbookPanel />
							</Suspense>
						),
					},
					{
						key: 'focus',
						title: 'Focus',
						content: (
							<Suspense fallback={loading}>
								<FocusPanel />
							</Suspense>
						),
					},
					{
						key: 'charter',
						title: 'Charter',
						content: <CrewCharterSection />,
					},
					{
						key: 'timezone',
						title: 'Time zone',
						content: (
							<Section title="Time zone">
								<TimeZoneSetting />
							</Section>
						),
					},
					{
						key: 'standards',
						title: 'Fleet standards',
						wide: true,
						content: (
							<Suspense fallback={loading}>
								<StandardsPanel />
							</Suspense>
						),
					},
				]
			: [
					documentsSection,
					{
						key: 'charter',
						title: 'Charter',
						content: <CharterPanel room={room} />,
					},
					...(room === 'command-1'
						? [
								{
									key: 'weekly',
									title: 'Weekly meeting',
									content: (
										<Section title="Weekly meeting">
											<BriefNow />
											<OpenWorkCap />
										</Section>
									),
								},
							]
						: []),
					{
						key: room,
						title: displayName(room),
						content: (
							<Suspense fallback={loading}>
								<MemberLog agent={room} />
							</Suspense>
						),
					},
					{
						key: 'rituals',
						title: 'Rituals',
						content: (
							<Suspense fallback={loading}>
								<AgentRituals agent={room} />
							</Suspense>
						),
					},
					...(room === 'product-1'
						? [
								{
									key: 'github',
									title: 'GitHub',
									content: (
										<Suspense fallback={loading}>
											<GithubLogsByProject />
										</Suspense>
									),
								},
							]
						: []),
					...(room === 'product-2'
						? [
								{
									key: 'painter-styles',
									title: 'Painter styles',
									content: (
										<Suspense fallback={loading}>
											<PainterStyles />
										</Suspense>
									),
								},
							]
						: []),
				]
}

// Beside a timeline, what the room is about, with a link to the same at full
// width on Settings. On a phone the sections fold, with the first open.
export function DetailsPanel({
	room,
	project = null,
	onClose,
}: {
	room: DetailsRoom
	// The project whose room this is, for a project's room.
	project?: ProjectType | null
	onClose: () => void
}) {
	const sections = useDetailsSections(room, project)
	return (
		<SidePanel
			title="Details"
			label={`About ${roomTitle(room, project)}`}
			testId="details-panel"
			testKey={project ? projectPlace(project.key) : room}
			actions={<FullDetailsLink room={room} project={project} />}
			onClose={onClose}
		>
			<DetailsSections sections={sections} />
		</SidePanel>
	)
}

function FullDetailsLink({
	room,
	project,
}: {
	room: DetailsRoom
	project: ProjectType | null
}) {
	const target = project
		? ({ to: '/settings/projects/$key', params: { key: project.key } } as const)
		: room === CREW
			? ({ to: '/settings/general' } as const)
			: ({ to: '/settings/agents/$agent', params: { agent: room } } as const)
	return (
		<IconTip
			label="Open on Settings"
			render={
				<Link
					{...target}
					className={buttonVariants({ variant: 'ghost', size: 'icon' })}
					data-testid="details-full"
				/>
			}
		>
			<Maximize2 />
		</IconTip>
	)
}

// The details at full width, for the settings page: two newspaper columns
// on a wide screen, so a long section does not leave a hole beside it. Each
// section keeps a reading width and clear space on its right, so a card in
// one column never runs up against the next column's heading.
export function DetailsPage({ sections }: { sections: Array<DetailsSection> }) {
	return (
		<div className="@container">
			<div className="@4xl:columns-2 @4xl:gap-x-8">
				{sections.map((section) => (
					<div
						key={section.key}
						className={cn(
							'mb-8 min-w-0 break-inside-avoid',
							section.wide
								? 'max-w-[50rem] [column-span:all]'
								: 'max-w-2xl @4xl:pe-10'
						)}
						data-testid="details-section"
						data-key={section.key}
					>
						{section.content}
					</div>
				))}
			</div>
		</div>
	)
}

// Plain stacked sections on a wide screen; an accordion on a phone, where
// the panel covers the room and the sections together run long.
function DetailsSections({ sections }: { sections: Array<DetailsSection> }) {
	const isMobile = useIsMobile()
	if (!isMobile) {
		return (
			<div className="space-y-8">
				{sections.map((section) => (
					<div
						key={section.key}
						data-testid="details-section"
						data-key={section.key}
					>
						{section.content}
					</div>
				))}
			</div>
		)
	}
	return (
		<Accordion defaultValue={[sections[0].key]} className="-mt-4">
			{sections.map((section) => (
				<AccordionItem
					key={section.key}
					value={section.key}
					data-testid="details-section"
					data-key={section.key}
				>
					<AccordionTrigger>{section.title}</AccordionTrigger>
					<AccordionContent className="text-base">
						{section.content}
					</AccordionContent>
				</AccordionItem>
			))}
		</Accordion>
	)
}

// Whether the details panel shows beside a room, and how to open and close
// it.
export function useDetailsPanel() {
	const [panel, setPanel] = useSidePanel('details')
	const open = panel !== null
	const close = () => setPanel(null)
	return { open, close, toggle: () => setPanel(open ? null : 'details') }
}

export function DocumentList({
	documents,
	empty = 'This room keeps no documents yet.',
}: {
	documents: Array<DocumentSummaryType>
	empty?: string
}) {
	return (
		<Section title="Documents">
			{documents.length ? (
				<ul className="bg-card divide-y rounded border">
					{documents.map((doc) => (
						<li key={doc.id}>
							<DocumentLink
								doc={doc.id}
								className="hover:bg-muted flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm"
								data-testid="room-document"
								data-key={doc.name}
							>
								<FileText className="text-muted-foreground size-4 shrink-0" />
								<span className="me-auto">{doc.name}</span>
								<span className="text-muted-foreground text-xs">
									{doc.at
										? `Revision ${doc.revision}, ${dayLabel(doc.at)}`
										: 'Not written yet'}
								</span>
							</DocumentLink>
						</li>
					))}
				</ul>
			) : (
				<Empty>{empty}</Empty>
			)}
		</Section>
	)
}

function MemberLog({ agent }: { agent: CrewKey }) {
	const { data: workspace } = useSuspenseQuery(workspaceQuery(agent))
	const name = displayName(agent)
	const waiting = workspace.cards.filter((card) => !card.answer)
	const openCount = waiting.length + workspace.openItems.length
	return (
		<div className="space-y-5" data-testid="room-member" data-key={agent}>
			<ProfileCard agent={agent} />
			{workspace.statusLine && (
				<p className="text-sm" data-testid="room-status-line">
					<span className="text-muted-foreground">
						Status line, {dayLabel(workspace.statusLine.at)}:{' '}
					</span>
					{workspace.statusLine.text}
				</p>
			)}
			{workspace.character && (
				<CharacterEditor agent={agent} character={workspace.character} />
			)}
			<Section title={`${name}'s to-dos`}>
				{!workspace.todos.length && <Empty>Nothing on {name}'s list.</Empty>}
				<TodoList agent={agent} todos={workspace.todos} />
			</Section>
			<Section title={`Open with you · ${openCount}`}>
				{openCount ? (
					<div className="space-y-3">
						{waiting.map((card) =>
							card.card?.kind === 'change' ? (
								<ChangeCard key={card.id} message={card} />
							) : (
								<RoomCard key={card.id} message={card} />
							)
						)}
						{workspace.openItems.length > 0 && (
							<OpenItems agent={agent} items={workspace.openItems} />
						)}
					</div>
				) : (
					<Empty>Nothing is waiting on you.</Empty>
				)}
			</Section>
			<MemoryList agent={agent} memory={workspace.memory} />
		</div>
	)
}

function OpenItems({
	agent,
	items,
}: {
	agent: CrewKey
	items: Array<OpenItemType>
}) {
	const edit = useEditOpenItem(agent)
	const close = useCloseOpenItem(agent)
	return (
		<ul className="bg-card divide-y rounded border">
			{items.map((item) => (
				<EditableEntry
					key={item.id}
					id={item.id}
					text={item.title}
					label="Open item"
					busy={edit.isPending || close.isPending}
					onSave={(title) => edit.mutateAsync({ id: item.id, title })}
					onDelete={() => close.mutateAsync(item.id)}
					deleteLabel="Close this item"
					deleteIcon={<CheckCheck />}
					quiet
					className="px-4 py-2.5"
					testId="agent-open-item"
				>
					{item.title}
					{item.tag && (
						<span className="text-muted-foreground ms-2 text-xs">
							{item.tag}
						</span>
					)}
				</EditableEntry>
			))}
		</ul>
	)
}

function ProfileCard({ agent }: { agent: CrewKey }) {
	const { data: room } = useQuery(roomQuery())
	const member = crew[agent]
	const name = displayName(agent)
	return (
		<header className="bg-card @container rounded border shadow-xs">
			<div className="flex items-center gap-3 p-4">
				<AgentAvatar agent={agent} />
				<div className="min-w-0">
					<h3 className="font-semibold">{name}</h3>
					<p className="text-muted-foreground text-xs">
						{member.title}
						{member.schedule ? ` · ${member.schedule}` : ''}
						{isWorkingIn(room?.statuses[agent], inOwnRoom)
							? ' · working now'
							: ''}
					</p>
				</div>
			</div>
			<div className="border-t px-4 py-3">
				<h4 className="text-muted-foreground mb-2 text-xs font-semibold">
					Looks after
				</h4>
				<ul className="space-y-2 text-sm" data-testid="agent-looks-after">
					{member.looksAfter.map((line) => (
						<li key={line} className="flex gap-2.5">
							<span
								aria-hidden
								className="bg-primary-400 mt-2 size-1.5 shrink-0 rounded-full"
							/>
							{line}
						</li>
					))}
				</ul>
			</div>
			{!member.active && (
				<p
					className="text-muted-foreground border-t px-4 py-3 text-sm"
					data-testid="agent-not-started"
				>
					{name} has not started yet. Messages for {name} wait here until it
					does.
				</p>
			)}
		</header>
	)
}

// What the admin wrote about a project on the Projects page, where it is
// edited.
function ProjectFacts({ project }: { project: ProjectType }) {
	return (
		<Section title={project.name}>
			<div
				className="space-y-3 text-sm"
				data-testid="project-facts"
				data-key={project.key}
			>
				{project.description && <p>{project.description}</p>}
				<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
					<dt className="text-muted-foreground">
						{project.repos.length > 1 ? 'Repositories' : 'Repository'}
					</dt>
					<dd className="min-w-0">
						{project.repos.length
							? project.repos.map((repo) => (
									<span key={repo} className="block truncate">
										<ExternalAnchor href={`https://github.com/${repo}`}>
											{repo}
										</ExternalAnchor>
									</span>
								))
							: 'None yet'}
					</dd>
					<dt className="text-muted-foreground">Runs at</dt>
					<dd className="min-w-0 truncate">
						{project.url ? (
							<ExternalAnchor href={project.url}>
								{project.url.replace(/^https?:\/\//, '')}
							</ExternalAnchor>
						) : (
							'Nowhere yet'
						)}
					</dd>
				</dl>
				<Link
					to="/projects"
					hash={project.key}
					className="text-muted-foreground hover:text-foreground inline-block underline underline-offset-2"
					data-testid="project-facts-edit"
				>
					Edit on the Projects page
				</Link>
			</div>
		</Section>
	)
}

function ExternalAnchor({
	href,
	children,
}: {
	href: string
	children: ReactNode
}) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			className="inline-flex max-w-full items-center gap-1 underline underline-offset-2"
		>
			<span className="truncate">{children}</span>
			<ExternalLink className="size-3 shrink-0" />
		</a>
	)
}
