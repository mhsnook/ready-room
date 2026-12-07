import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext, useRouterState } from '@tanstack/react-router'
import {
	BarChart3,
	FolderCog,
	LogOut,
	Menu,
	MessageSquareText,
	MessagesSquare,
	Settings,
} from 'lucide-react'
import { signOut } from '@/lib/session'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Sheet,
	SheetContent,
	SheetTitle,
	SheetTrigger,
} from '@/components/ui/sheet'
import {
	adminAuthor,
	crew,
	isSharedPlace,
	roomOfPlace,
	placeOf,
	projectOfPlace,
	projectPlace,
	READY_ROOM,
	roomKeys,
	roomNames,
	type CrewKey,
	type CrewMessageType,
	type RoomKey,
	type PlaceType,
	type SharedPlaceType,
} from '../../../shared/crew'
import {
	inOwnRoom,
	isNewFor,
	isWorkingIn,
	roomQuery,
	agentRoomQuery,
} from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { threadCounts, useThreadRows } from '@/lib/open-threads'
import { plural } from '../../../shared/standards'
import { focusQuery } from '@/lib/focus'
import { AdminAvatar, AgentAvatar, ProjectAvatar, Dot } from './crew-parts'

// A blue count is of things with something new: a room's own timeline is
// one, and each open thread in it another. A timeline the admin has never
// opened has nothing new, however much is in it.
const timelineIsNew = (
	messages: Array<CrewMessageType>,
	seenAt: string | null,
	myAuthor: string
) => messages.some((m) => isNewFor(m, seenAt, myAuthor))

const previewOf = (message: CrewMessageType, myAuthor: string) =>
	`${message.author === myAuthor ? 'You' : message.authorName}: ${message.card?.title ?? (message.body || imagesNote(message.images.length))}`

const imagesNote = (count: number) =>
	count === 1 ? 'an image' : `${count} images`

// The app's frame: dark in both modes, like a browser's chrome around the
// light page.
export function CrewSidebar({ onNavigate }: { onNavigate?: () => void }) {
	const { me } = useRouteContext({ from: '/_admin' })
	const email = me.email
	const myAuthor = adminAuthor(me.uid)
	const { data: projects } = useQuery(projectsQuery())
	const { data: focus } = useQuery(focusQuery())
	const threads = threadCounts(useThreadRows(myAuthor))
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	})
	return (
		<nav
			aria-label="The crew"
			className="bg-chrome text-chrome-foreground flex h-full flex-col"
		>
			<div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
				<span aria-hidden className="bg-chrome-accent h-2 w-6 rounded-full" />
				<span className="font-wordmark text-chrome-accent text-[22px] leading-none font-semibold tracking-[.16em]">
					READY ROOM
				</span>
			</div>
			<div className="flex-1 space-y-4 overflow-y-auto px-2.5 pb-3">
				<ul>
					<SharedRoomItem
						place={READY_ROOM}
						avatar={<AgentAvatar agent="crew" size="sm" />}
						name="Ready Room"
						here={pathname === '/'}
						threads={threads}
						myAuthor={myAuthor}
						onNavigate={onNavigate}
					/>
					<li>
						<Link
							to="/threads"
							onClick={onNavigate}
							data-testid="open-threads-link"
							activeOptions={{ includeSearch: false }}
							className={rowClass}
						>
							<span className="text-chrome-muted grid size-5 place-items-center [&_svg]:size-4">
								<MessagesSquare />
							</span>
							<span className="min-w-0 flex-1 truncate">Open threads</span>
							<CountPills unread={threads.unread} open={threads.open} />
						</Link>
					</li>
				</ul>
				<SidebarSection
					title="Projects"
					action={
						<Link
							to="/projects"
							onClick={onNavigate}
							data-testid="projects-link"
							aria-label="Projects"
							title="Projects"
							className="text-chrome-muted hover:text-chrome-foreground -my-1 rounded p-1"
						>
							<FolderCog className="size-3.5" />
						</Link>
					}
				>
					{(projects ?? []).map((project) => (
						<SharedRoomItem
							key={project.key}
							place={projectPlace(project.key)}
							avatar={<ProjectAvatar project={project} />}
							name={project.name}
							parked={focus?.some(
								(item) =>
									item.project === project.key && item.state === 'parked'
							)}
							here={pathname === `/project/${project.key}`}
							threads={threads}
							myAuthor={myAuthor}
							onNavigate={onNavigate}
						/>
					))}
				</SidebarSection>
				<SidebarSection
					title="Crew"
					action={
						threads.open > 0 && (
							<span className="text-chrome-muted text-[11px]">
								{plural(threads.open, 'open thread', 'open threads')}
							</span>
						)
					}
				>
					{roomKeys.map((room) => (
						<AgentRoomItem
							key={room}
							agent={room}
							here={pathname === `/room/${room}`}
							open={threads.byPlace.get(placeOf(room)) ?? 0}
							threadsUnread={threads.unreadByPlace.get(placeOf(room)) ?? 0}
							myAuthor={myAuthor}
							onNavigate={onNavigate}
						/>
					))}
				</SidebarSection>
				<ul>
					<UtilityLink
						to="/activity"
						icon={<BarChart3 />}
						label="Activity"
						onNavigate={onNavigate}
					/>
					<UtilityLink
						to="/feedback"
						icon={<MessageSquareText />}
						label="Feedback"
						testId="admin-feedback-link"
						onNavigate={onNavigate}
					/>
				</ul>
			</div>
			<div className="text-chrome-muted flex flex-wrap gap-x-4 gap-y-1 px-5 pb-2.5 text-[11.5px]">
				<span className="flex items-center gap-1.5">
					<span className={cn(countPill, 'bg-chrome-accent text-chrome')}>
						{threads.unread}
					</span>
					unread
				</span>
				<span className="flex items-center gap-1.5">
					<span className={cn(countPill, 'border-chrome-muted border')}>
						{threads.open}
					</span>
					open {threads.open === 1 ? 'thread' : 'threads'}
				</span>
			</div>
			<div className="border-chrome-border mx-2.5 flex items-center gap-2.5 border-t px-2.5 py-3">
				<AdminAvatar name={email} size="sm" />
				<span className="min-w-0 flex-1 truncate text-[13px]">{email}</span>
				<Link
					to="/settings"
					onClick={onNavigate}
					aria-label="Settings"
					title="Settings"
					data-testid="settings-link"
					className={chromeIconButton}
				>
					<Settings />
				</Link>
				<button
					type="button"
					aria-label="Sign out"
					title="Sign out"
					onClick={signOut}
					className={chromeIconButton}
				>
					<LogOut />
				</button>
			</div>
		</nav>
	)
}

export const chromeIconButton =
	'text-chrome-muted hover:bg-chrome-active hover:text-chrome-foreground data-[status=active]:bg-chrome-active data-[status=active]:text-chrome-accent grid size-7 shrink-0 cursor-pointer place-items-center rounded-md [&_svg]:size-4'

const rowClass =
	'hover:bg-chrome-active/60 data-[status=active]:bg-chrome-active flex h-9 items-center gap-3 rounded-md px-3 data-[status=active]:font-semibold data-[status=active]:text-white'

function SidebarSection({
	title,
	action,
	children,
}: {
	title: string
	action?: ReactNode
	children: ReactNode
}) {
	return (
		<section>
			<div className="flex items-center justify-between px-3 pb-1">
				<h2 className="text-chrome-muted text-xs font-semibold">{title}</h2>
				{action}
			</div>
			<ul>{children}</ul>
		</section>
	)
}

function UtilityLink({
	to,
	icon,
	label,
	testId,
	onNavigate,
}: {
	to: '/activity' | '/feedback'
	icon: ReactNode
	label: string
	testId?: string
	onNavigate?: () => void
}) {
	return (
		<li>
			<Link
				to={to}
				onClick={onNavigate}
				data-testid={testId}
				className={cn(
					rowClass,
					'text-chrome-muted hover:text-chrome-foreground [&_svg]:size-4'
				)}
			>
				<span className="grid size-5 place-items-center">{icon}</span>
				{label}
			</Link>
		</li>
	)
}

function SharedRoomItem({
	place,
	avatar,
	name,
	parked = false,
	here,
	threads,
	myAuthor,
	onNavigate,
}: {
	place: SharedPlaceType
	avatar: ReactNode
	name: string
	parked?: boolean
	here: boolean
	threads: ReturnType<typeof threadCounts>
	myAuthor: string
	onNavigate?: () => void
}) {
	const { data: room } = useQuery(roomQuery(place))
	const { data: crewRoom } = useQuery(roomQuery())
	const messages = room?.messages ?? []
	const last = messages.at(-1)
	return (
		<SidebarItem
			avatar={avatar}
			name={name}
			preview={
				last ? previewOf(last, myAuthor) : 'Nobody has said anything yet'
			}
			unread={
				here
					? 0
					: Number(timelineIsNew(messages, room?.seenAt ?? null, myAuthor)) +
						(threads.unreadByPlace.get(place) ?? 0)
			}
			open={threads.byPlace.get(place) ?? 0}
			note={parked ? 'parked' : undefined}
			parked={parked}
			cards={crewRoom?.openCards?.[place] ?? 0}
			target={place}
			onNavigate={onNavigate}
		/>
	)
}

function AgentRoomItem({
	agent,
	here,
	open,
	threadsUnread,
	myAuthor,
	onNavigate,
}: {
	agent: CrewKey
	here: boolean
	open: number
	threadsUnread: number
	myAuthor: string
	onNavigate?: () => void
}) {
	const { data: crewRoom } = useQuery(roomQuery())
	const { data: timeline } = useQuery(agentRoomQuery(agent))
	const last = timeline?.messages.at(-1)
	const { active } = crew[agent]
	const working = isWorkingIn(crewRoom?.statuses[agent], inOwnRoom)
	return (
		<SidebarItem
			avatar={<AgentAvatar agent={agent} size="sm" />}
			name={roomNames[agent]}
			preview={
				working
					? 'Working…'
					: last
						? previewOf(last, myAuthor)
						: active
							? crew[agent].title
							: 'Has not started yet'
			}
			note={working ? 'working…' : active ? undefined : 'not started'}
			working={working}
			unread={
				here || !timeline
					? 0
					: Number(
							timelineIsNew(timeline.messages, timeline.seenAt, myAuthor)
						) + threadsUnread
			}
			cards={crewRoom?.openCards?.[placeOf(agent)] ?? 0}
			open={open}
			dim={!active}
			target={agent}
			onNavigate={onNavigate}
		/>
	)
}

function SidebarItem({
	avatar,
	name,
	preview,
	note,
	working = false,
	unread,
	open = 0,
	cards = 0,
	dim = false,
	parked = false,
	target,
	onNavigate,
}: {
	avatar: ReactNode
	name: string
	// The last message, shown on hover.
	preview: string
	// A word after the name: "parked", "not started", "working…".
	note?: string
	working?: boolean
	unread: number
	// Open threads in the room.
	open?: number
	// Cards that wait on the admin in the room and its threads.
	cards?: number
	dim?: boolean
	// A project's room whose project the admin has parked.
	parked?: boolean
	target: RoomKey | SharedPlaceType
	onNavigate?: () => void
}) {
	return (
		<li>
			<Link
				{...placeLink(target)}
				onClick={onNavigate}
				data-testid="crew-sidebar-item"
				data-key={target}
				data-parked={parked || undefined}
				title={preview.replaceAll('**', '').replace(/\s+/g, ' ')}
				activeOptions={{ exact: true, includeSearch: false }}
				className={cn(rowClass, (dim || parked) && 'text-chrome-muted')}
			>
				{avatar}
				<span className="min-w-0 flex-1 truncate">{name}</span>
				{note && (
					<span
						className={cn(
							'shrink-0 text-[11.5px] font-normal',
							working ? 'text-chrome-accent' : 'text-chrome-muted'
						)}
					>
						{note}
					</span>
				)}
				{cards > 0 && (
					<Dot
						kind="waiting"
						title={`${plural(cards, 'card waits', 'cards wait')} on you`}
						testId="crew-sidebar-cards"
					/>
				)}
				<CountPills unread={unread} open={open} />
			</Link>
		</li>
	)
}

export function CountPills({
	unread,
	open,
	testId = 'crew-sidebar',
}: {
	unread: number
	open: number
	testId?: string
}) {
	return (
		<>
			{unread > 0 && (
				<span
					className={cn(countPill, 'bg-chrome-accent text-chrome')}
					title={plural(
						unread,
						'thing with something new',
						'things with something new'
					)}
					data-testid={`${testId}-unread`}
				>
					{unread}
				</span>
			)}
			{open > 0 && (
				<span
					className={cn(countPill, 'border-chrome-muted border')}
					title={plural(open, 'open thread', 'open threads')}
					data-testid={`${testId}-open`}
				>
					{open}
				</span>
			)}
		</>
	)
}

const countPill =
	'grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[11px] leading-none font-semibold'

// The link props for a room, by its key or its place.
export const placeLink = (target: RoomKey | PlaceType) => {
	if (target === READY_ROOM) return { to: '/' as const }
	const project = projectOfPlace(target)
	if (project && isSharedPlace(target)) {
		return { to: '/project/$key' as const, params: { key: project } }
	}
	const room = roomOfPlace(target) ?? (target as RoomKey)
	return { to: '/room/$room' as const, params: { room } }
}

// The sidebar folds away below the md breakpoint; page headers show this
// button instead.
export function MobileSidebarButton({ className }: { className?: string }) {
	const [open, setOpen] = useState(false)
	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				render={
					<Button
						variant="ghost"
						size="icon"
						aria-label="Open the crew list"
						className={cn('md:hidden', className)}
					/>
				}
			>
				<Menu />
			</SheetTrigger>
			<SheetContent
				side="left"
				className="bg-chrome text-chrome-foreground w-72 border-none p-0"
			>
				<SheetTitle className="sr-only">The crew</SheetTitle>
				<CrewSidebar onNavigate={() => setOpen(false)} />
			</SheetContent>
		</Sheet>
	)
}
