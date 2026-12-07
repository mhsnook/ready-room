import type { ComponentProps, ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
	ArrowLeft,
	Check,
	ChevronDown,
	CircleCheckBig,
	ExternalLink,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { crew, displayName, type RoomKey } from '../../../shared/crew'
import { plural } from '../../../shared/standards'
import { useCloseThread } from '@/lib/crew'
import { dayLabel, shortWhen } from '@/lib/format'
import { projectName, projectsQuery, sharedRoomName } from '@/lib/projects'
import {
	closedRows,
	isQuiet,
	matchesFilter,
	quietDays,
	roomLabel,
	threadTitle,
	useMinuteClock,
	type ThreadFilter,
	type ThreadRow,
} from '@/lib/open-threads'
import { AgentAvatar, ProjectAvatar } from './crew-parts'
import { AddressBar } from './address-bar'
import { MobileSidebarButton } from './crew-sidebar'
import { ThreadBody, ThreadScroll } from './dm-thread'
import { SidePanel } from './side-panel'

export type OpenThreadsSearch = {
	thread?: string
	show?: ThreadFilter
	room?: RoomKey
}

const filters: Array<{ key: ThreadFilter | undefined; label: string }> = [
	{ key: undefined, label: 'All' },
	{ key: 'waiting', label: 'Waiting on you' },
	{ key: 'quiet', label: 'Quiet' },
]

const emptyText = {
	waiting: 'Nothing waits on you.',
	quiet: 'No thread has gone quiet.',
}

export function OpenThreadsList({
	rows,
	now,
	search,
}: {
	rows: Array<ThreadRow>
	now: number
	search: OpenThreadsSearch
}) {
	const open = rows.filter((row) => !row.closedAt)
	const rooms = [
		...new Set([
			...open.map((row) => row.room),
			...(search.room ? [search.room] : []),
		]),
	]
	const picked = rows.filter((row) => !search.room || row.room === search.room)
	const inRoom = picked.filter((row) => !row.closedAt)
	const shown = inRoom.filter((row) => matchesFilter(row, search.show, now))
	const closed = closedRows(picked, now)
	return (
		<section
			aria-label="Open threads"
			className="flex min-h-0 w-full flex-col bg-neutral-50 md:w-[26rem] md:shrink-0 md:border-e lg:w-[28rem]"
		>
			<header className="space-y-2 px-4 pt-3 pb-2">
				<div className="flex items-center gap-2">
					<MobileSidebarButton />
					<h1 className="text-base font-semibold">Open threads</h1>
					<span
						className="text-muted-foreground text-meta"
						data-testid="open-threads-total"
					>
						{open.length} across {plural(rooms.length, 'room', 'rooms')}
					</span>
				</div>
				<p className="text-muted-foreground text-meta">
					Every thread you have going, newest activity first
				</p>
				<div className="flex items-center gap-1">
					{filters.map((filter) => (
						<Link
							key={filter.label}
							to="/threads"
							search={(prev) => ({ ...prev, show: filter.key })}
							className={cn(
								'text-meta rounded-md border px-2 py-0.5 font-medium whitespace-nowrap',
								search.show === filter.key
									? 'border-foreground bg-foreground text-background'
									: 'bg-card hover:border-neutral-400'
							)}
							aria-current={search.show === filter.key || undefined}
							data-testid="open-threads-filter"
							data-key={filter.key ?? 'all'}
						>
							{filter.label}{' '}
							<span className="ms-0.5 opacity-70">
								{
									inRoom.filter((row) => matchesFilter(row, filter.key, now))
										.length
								}
							</span>
						</Link>
					))}
					<RoomPicker rooms={rooms} room={search.room} />
				</div>
			</header>
			<div className="min-h-0 flex-1 overflow-y-auto">
				{shown.length ? (
					<ul className="bg-card divide-y border-y">
						{shown.map((row) => (
							<ThreadRowItem
								key={row.root.id}
								row={row}
								now={now}
								selected={row.root.id === search.thread}
							/>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						{!open.length
							? 'No open threads. Start one in an agent’s room, or take a message in a shared room to a thread.'
							: search.show
								? emptyText[search.show]
								: 'No open threads in this room.'}
					</p>
				)}
				{closed.length > 0 && (
					<ClosedThisWeek rows={closed} selected={search.thread} />
				)}
			</div>
		</section>
	)
}

function RoomPicker({
	rooms,
	room,
}: {
	rooms: Array<RoomKey>
	room: RoomKey | undefined
}) {
	const navigate = useNavigate()
	const items = [
		{ value: '', label: 'Any room' },
		...rooms.map((key) => ({ value: key, label: roomLabel(key) })),
	]
	return (
		<Select
			value={room ?? ''}
			onValueChange={(value) =>
				void navigate({
					to: '/threads',
					search: (prev) => ({
						...prev,
						room: (value as RoomKey | '') || undefined,
					}),
				})
			}
			items={items}
		>
			<SelectTrigger
				className="text-meta ms-auto h-7 w-auto gap-1 border px-2 shadow-none"
				aria-label="Which room"
				data-testid="open-threads-room"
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
	)
}

// A thread's link opens it beside the list it is in: Open threads', or its
// room's.
function ThreadLink({
	row,
	inRoom,
	...props
}: { row: ThreadRow; inRoom: boolean } & Omit<
	ComponentProps<'a'>,
	'href' | 'ref'
>) {
	return inRoom ? (
		<Link
			to="/room/$room"
			params={{ room: row.room }}
			search={{ thread: row.root.id }}
			{...props}
		/>
	) : (
		<Link
			to="/threads"
			search={(prev) => ({ ...prev, thread: row.root.id })}
			{...props}
		/>
	)
}

function ThreadRowItem({
	row,
	now,
	selected,
	inRoom = false,
}: {
	row: ThreadRow
	now: number
	selected: boolean
	// In its room's list, which needs no room name.
	inRoom?: boolean
}) {
	const quiet = isQuiet(row, now)
	return (
		<li
			className={cn(
				'relative flex gap-3 px-4 py-2.5',
				selected
					? 'bg-primary-50 ring-primary-300 ring-1 ring-inset'
					: 'hover:bg-neutral-50'
			)}
			data-testid="open-thread"
			data-key={row.root.id}
		>
			<AgentAvatar agent={row.owner} />
			<div className="min-w-0 flex-1">
				<div className="flex items-baseline gap-2">
					<ThreadLink
						row={row}
						inRoom={inRoom}
						aria-current={selected || undefined}
						className="min-w-0 truncate text-sm font-semibold after:absolute after:inset-0"
					>
						{threadTitle(row.root)}
					</ThreadLink>
					{row.waiting > 0 && <WaitingChip />}
					<span className="text-muted-foreground text-meta ms-auto shrink-0">
						{shortWhen(row.lastAt)}
					</span>
				</div>
				<div className="text-muted-foreground text-meta mt-0.5 flex min-w-0 items-center gap-1.5">
					{!inRoom && (
						<span className="truncate">
							{roomLabel(row.room)}
							{row.kind === 'side-thread' &&
								`, a favour from ${displayName(row.helper)}`}
						</span>
					)}
					{row.project && <ProjectChip project={row.project} />}
					{quiet && (
						<span
							className="bg-muted text-foreground shrink-0 rounded px-1.5 font-medium"
							data-testid="open-thread-quiet"
						>
							Quiet {plural(quietDays(row, now), 'day', 'days')}
						</span>
					)}
					{quiet && row.kind === 'thread' && (
						<CloseItButton root={row.root.id} />
					)}
					{row.unread > 0 && (
						<span
							className="text-primary-700 ms-auto shrink-0 font-semibold"
							data-testid="open-thread-unread"
						>
							{row.unread} new
						</span>
					)}
				</div>
			</div>
		</li>
	)
}

// Above the row's link, which covers the whole row.
function CloseItButton({ root }: { root: string }) {
	const close = useCloseThread()
	return (
		<button
			type="button"
			className="text-primary-700 relative z-10 shrink-0 font-semibold hover:underline"
			disabled={close.isPending}
			data-testid="open-thread-close"
			onClick={() => close.mutate(root)}
		>
			Close it?
		</button>
	)
}

function WaitingChip() {
	return (
		<span
			className="bg-waiting text-waiting-foreground text-meta shrink-0 rounded px-1.5 font-medium"
			data-testid="open-thread-waiting"
		>
			Waiting on you
		</span>
	)
}

function ProjectChip({ project }: { project: string }) {
	const { data: name = project } = useQuery({
		...projectsQuery(),
		select: (projects) => projectName(projects, project),
	})
	return (
		<span className="flex shrink-0 items-center gap-1">
			<ProjectAvatar project={{ key: project, name }} size="xs" />
			{name}
		</span>
	)
}

function ClosedThisWeek({
	rows,
	selected,
	inRoom = false,
}: {
	rows: Array<ThreadRow>
	selected: string | undefined
	inRoom?: boolean
}) {
	return (
		<Collapsible className="px-4 py-3" data-testid="open-threads-closed">
			<CollapsibleTrigger className="text-muted-foreground text-meta group flex w-full min-w-0 items-center gap-1.5 text-start">
				<Check className="text-primary-700 size-3.5 shrink-0" />
				<span className="text-foreground shrink-0 font-semibold">
					Closed this week · {rows.length}
				</span>
				<span className="min-w-0 flex-1 truncate">
					{rows.map((row) => threadTitle(row.root)).join(', ')}
				</span>
				<ChevronDown className="size-3.5 shrink-0 group-data-panel-open:rotate-180" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<ul className="mt-1.5 space-y-1 ps-5">
					{rows.map((row) => (
						<li key={row.root.id}>
							<ThreadLink
								row={row}
								inRoom={inRoom}
								aria-current={row.root.id === selected || undefined}
								className="text-muted-foreground hover:text-foreground aria-[current]:text-foreground text-meta flex gap-2"
								data-testid="open-threads-closed-item"
								data-key={row.root.id}
							>
								<span className="min-w-0 flex-1 truncate">
									{threadTitle(row.root)}
								</span>
								<span className="shrink-0">
									{shortWhen(row.closedAt ?? '')}
								</span>
							</ThreadLink>
						</li>
					))}
				</ul>
			</CollapsibleContent>
		</Collapsible>
	)
}

// "today", "yesterday", a weekday within the week, then a date.
const onDay = (iso: string) => {
	const day = dayLabel(iso)
	return day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day
}

function useOpenedLine(row: ThreadRow) {
	const { data: projects = [] } = useQuery(projectsQuery())
	if (row.kind === 'side-thread') {
		return `${row.root.authorName} asked ${displayName(row.helper)} ${onDay(row.root.at)} · ${plural(row.replyCount, 'reply', 'replies')}`
	}
	const source = row.thread.source?.place
	const from = source
		? sharedRoomName(source, projects)
		: `your room with ${crew[row.owner].name}`
	return `Opened ${onDay(row.thread.at)} from ${from} · ${plural(row.replyCount + 1, 'message', 'messages')}`
}

// The bar over a thread: its title, who it is with, where it began, its
// project, and closing it. `children` are the icons before the close.
export function ThreadAddressBar({
	row,
	menu,
	children,
}: {
	row: ThreadRow
	menu?: boolean
	children?: ReactNode
}) {
	const close = useCloseThread()
	return (
		<AddressBar
			icon={<AgentAvatar agent={row.owner} size="sm" />}
			title={threadTitle(row.root)}
			about={useOpenedLine(row)}
			menu={menu}
		>
			{row.project && (
				<span className="text-muted-foreground text-meta me-1">
					<ProjectChip project={row.project} />
				</span>
			)}
			{children}
			{row.kind === 'thread' && !row.closedAt && (
				<Button
					variant="ghost"
					size="icon"
					title="Close thread"
					disabled={close.isPending}
					data-testid="crew-dm-thread-close"
					onClick={() => close.mutate(row.root.id)}
				>
					<span className="sr-only">Close thread</span>
					<CircleCheckBig />
				</Button>
			)}
		</AddressBar>
	)
}

// The selected thread, read and answered here as in its room.
export function OpenThreadPane({
	row,
	myAuthor,
}: {
	row: ThreadRow
	myAuthor: string
}) {
	const openInRoom = `Open in ${roomLabel(row.room)}`
	return (
		<>
			<ThreadAddressBar row={row}>
				<Button
					asChild
					variant="ghost"
					size="icon"
					title={openInRoom}
					data-testid="open-thread-in-room"
				>
					<Link
						to="/room/$room"
						params={{ room: row.room }}
						search={row.kind === 'thread' ? { thread: row.root.id } : {}}
					>
						<span className="sr-only">{openInRoom}</span>
						<ExternalLink />
					</Link>
				</Button>
				<Button
					asChild
					variant="ghost"
					size="icon"
					title="Back to the list"
					className="md:hidden"
				>
					<Link
						to="/threads"
						search={(prev) => ({ ...prev, thread: undefined })}
					>
						<span className="sr-only">Back to the list</span>
						<ArrowLeft />
					</Link>
				</Button>
			</ThreadAddressBar>
			{row.kind === 'thread' ? (
				<ThreadBody room={row.room} root={row.root.id} myAuthor={myAuthor} />
			) : (
				<SideThreadBody row={row} myAuthor={myAuthor} />
			)}
		</>
	)
}

// "Threads in this room": its open threads, newest activity first, and the
// ones closed this week.
export function RoomThreadList({
	rows,
	selected,
	onClose,
}: {
	rows: Array<ThreadRow>
	selected: string | undefined
	onClose: () => void
}) {
	const now = useMinuteClock()
	const open = rows
		.filter((row) => !row.closedAt)
		.toSorted((a, b) => b.lastAt.localeCompare(a.lastAt))
	const closed = closedRows(rows, now)
	return (
		<SidePanel
			title="Threads in this room"
			testId="crew-thread-list"
			onClose={onClose}
			bodyClassName="p-0"
		>
			{open.length ? (
				<ul className="bg-card divide-y border-b">
					{open.map((row) => (
						<ThreadRowItem
							key={row.root.id}
							row={row}
							now={now}
							selected={row.root.id === selected}
							inRoom
						/>
					))}
				</ul>
			) : (
				<p className="text-muted-foreground px-4 py-6 text-sm">
					No open threads. Start one with +, or from a message.
				</p>
			)}
			{closed.length > 0 && (
				<ClosedThisWeek rows={closed} selected={selected} inRoom />
			)}
		</SidePanel>
	)
}

// A side-thread laid out in full. Only the two agents write in it.
function SideThreadBody({
	row,
	myAuthor,
}: {
	row: Extract<ThreadRow, { kind: 'side-thread' }>
	myAuthor: string
}) {
	return (
		<>
			<ThreadScroll
				agent={row.helper}
				// With its thread, the first message would fold the replies
				// under itself a second time.
				messages={[{ ...row.root, thread: null }, ...row.replies]}
				shown={(conversation) => conversation === `thread:${row.root.id}`}
				myAuthor={myAuthor}
				newSince={null}
				root={row.root.id}
			/>
			<p
				className="text-muted-foreground border-t px-4 py-3 text-center text-sm"
				data-testid="open-thread-side-foot"
			>
				{row.closedAt
					? 'This side-thread is closed.'
					: `A favour between ${row.root.authorName} and ${displayName(row.helper)}. Only they write here.`}
			</p>
		</>
	)
}
