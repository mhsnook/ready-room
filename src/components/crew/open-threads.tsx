import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
	ArrowLeft,
	Check,
	ChevronDown,
	CircleCheckBig,
	ExternalLink,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { toastError } from '@/components/ui/sonner'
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
import {
	crew,
	displayName,
	projectOfPlace,
	READY_ROOM,
	type RoomKey,
	type SharedPlaceType,
} from '../../../shared/crew'
import { threadQuery, useCloseThread } from '@/lib/crew'
import { dayLabel, shortWhen } from '@/lib/format'
import { projectsQuery } from '@/lib/projects'
import {
	closedThisWeek,
	isQuiet,
	matchesFilter,
	quietDays,
	roomLabel,
	threadTitle,
	type ThreadFilter,
	type ThreadRow,
} from '@/lib/open-threads'
import { AgentAvatar, ProjectAvatar } from './crew-parts'
import { AddressBar } from './address-bar'
import { MobileSidebarButton } from './crew-sidebar'
import { ThreadBody, ThreadScroll } from './dm-thread'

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

const plural = (count: number, one: string, many = `${one}s`) =>
	`${count} ${count === 1 ? one : many}`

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
	const rooms = [...new Set(open.map((row) => row.room))]
	const inRoom = open.filter((row) => !search.room || row.room === search.room)
	const shown = inRoom.filter((row) => matchesFilter(row, search.show, now))
	const closed = rows
		.filter(
			(row) =>
				closedThisWeek(row, now) && (!search.room || row.room === search.room)
		)
		.toSorted((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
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
						{open.length} across {plural(rooms.length, 'room')}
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
							: search.show === 'waiting'
								? 'Nothing waits on you.'
								: search.show === 'quiet'
									? 'No thread has gone quiet.'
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

function ThreadRowItem({
	row,
	now,
	selected,
}: {
	row: ThreadRow
	now: number
	selected: boolean
}) {
	const close = useCloseThread()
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
					<Link
						to="/threads"
						search={(prev) => ({ ...prev, thread: row.root.id })}
						aria-current={selected || undefined}
						className="min-w-0 truncate text-sm font-semibold after:absolute after:inset-0"
					>
						{threadTitle(row.root)}
					</Link>
					{row.waiting > 0 && <WaitingChip />}
					<span className="text-muted-foreground text-meta ms-auto shrink-0">
						{shortWhen(row.lastAt)}
					</span>
				</div>
				<div className="text-muted-foreground text-meta mt-0.5 flex min-w-0 items-center gap-1.5">
					<span className="truncate">
						{roomLabel(row.room)}
						{row.kind === 'side-thread' &&
							`, a favour from ${displayName(row.helper)}`}
					</span>
					{row.project && <ProjectChip project={row.project} />}
					{quiet && (
						<span
							className="bg-muted text-foreground shrink-0 rounded px-1.5 font-medium"
							data-testid="open-thread-quiet"
						>
							Quiet {plural(quietDays(row, now), 'day')}
						</span>
					)}
					{quiet && row.kind === 'thread' && (
						<button
							type="button"
							className="text-primary-700 relative z-10 shrink-0 font-semibold hover:underline"
							disabled={close.isPending}
							data-testid="open-thread-close"
							onClick={() =>
								close.mutate(row.root.id, {
									onError: (error) => toastError(error.message),
								})
							}
						>
							Close it?
						</button>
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
		select: (projects) => projects.find((one) => one.key === project)?.name,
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
}: {
	rows: Array<ThreadRow>
	selected: string | undefined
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
							<Link
								to="/threads"
								search={(prev) => ({ ...prev, thread: row.root.id })}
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
							</Link>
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
	const { data: projects } = useQuery(projectsQuery())
	const replies = row.replies.filter((reply) => !reply.receipt).length
	if (row.kind === 'side-thread') {
		return `${row.root.authorName} asked ${displayName(row.helper)} ${onDay(row.root.at)} · ${plural(replies, 'reply', 'replies')}`
	}
	const source = row.thread.source?.place
	const from = source
		? sharedRoomName(source, projects ?? [])
		: `your room with ${crew[row.owner].name}`
	return `Opened ${onDay(row.thread.at)} from ${from} · ${plural(replies + 1, 'message')}`
}

const sharedRoomName = (
	place: SharedPlaceType,
	projects: Array<{ key: string; name: string }>
) => {
	if (place === READY_ROOM) return 'the Ready Room'
	const key = projectOfPlace(place)
	return `${projects.find((project) => project.key === key)?.name ?? key}'s room`
}

// The selected thread, read and answered here as in its room.
export function OpenThreadPane({
	row,
	myAuthor,
}: {
	row: ThreadRow
	myAuthor: string
}) {
	const close = useCloseThread()
	const about = useOpenedLine(row)
	const openInRoom = `Open in ${roomLabel(row.room)}`
	return (
		<>
			<AddressBar
				icon={<AgentAvatar agent={row.owner} size="sm" />}
				title={threadTitle(row.root)}
				about={about}
			>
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
				{row.kind === 'thread' && !row.closedAt && (
					<Button
						variant="ghost"
						size="icon"
						title="Close thread"
						disabled={close.isPending}
						data-testid="crew-dm-thread-close"
						onClick={() =>
							close.mutate(row.root.id, {
								onError: (error) => toastError(error.message),
							})
						}
					>
						<span className="sr-only">Close thread</span>
						<CircleCheckBig />
					</Button>
				)}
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
			</AddressBar>
			{row.kind === 'thread' ? (
				<ThreadBody room={row.room} root={row.root.id} myAuthor={myAuthor} />
			) : (
				<SideThreadBody
					room={row.room}
					root={row.root.id}
					myAuthor={myAuthor}
				/>
			)}
		</>
	)
}

// A side-thread laid out in full. Only the two agents write in it.
function SideThreadBody({
	room,
	root,
	myAuthor,
}: {
	room: RoomKey
	root: string
	myAuthor: string
}) {
	const { data } = useSuspenseQuery(threadQuery(room))
	const first = data.messages.find((message) => message.id === root)
	if (!first?.thread) {
		return (
			<p className="text-muted-foreground p-4 text-sm">
				This side-thread is not in {roomLabel(room)}.
			</p>
		)
	}
	const { with: helper, closedAt } = first.thread
	return (
		<>
			<ThreadScroll
				agent={helper}
				// With its thread, the first message would fold the replies
				// under itself a second time.
				messages={[{ ...first, thread: null }, ...(data.replies[root] ?? [])]}
				shown={(conversation) => conversation === `thread:${root}`}
				myAuthor={myAuthor}
				newSince={null}
				root={root}
			/>
			<p
				className="text-muted-foreground border-t px-4 py-3 text-center text-sm"
				data-testid="open-thread-side-foot"
			>
				{closedAt
					? 'This side-thread is closed.'
					: `A favour between ${first.authorName} and ${displayName(helper)}. Only they write here.`}
			</p>
		</>
	)
}
