import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
	ArrowLeft,
	Check,
	ChevronDown,
	CircleCheckBig,
	CornerUpLeft,
	ExternalLink,
	Info,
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
import {
	displayName,
	threadTitle,
	type ThreadType,
	type PlaceType,
} from '../../../shared/crew'
import { plural } from '../../../shared/standards'
import { messageElementId, threadsQuery, useCloseThread } from '@/lib/crew'
import { dayLabel, shortWhen } from '@/lib/format'
import { projectsQuery } from '@/lib/projects'
import { placeLink, withThread } from '@/lib/room-tabs'
import { Toolbar, ToolbarLink } from '@/components/ui/toolbar'
import {
	byLatest,
	closedRows,
	favoursToday,
	stillOpen,
	isQuiet,
	listedUnder,
	quietDays,
	placeLabel,
	useMinuteClock,
	type ThreadFilter,
	type ThreadRow,
} from '@/lib/open-threads'
import { AgentAvatars, ProjectChip } from './crew-parts'
import { AddressBar, AddressBarButton } from './address-bar'
import { MobileSidebarButton } from './crew-sidebar'
import { ThreadBody } from './dm-thread'
import { FavourChip } from './favour-chip'
import { ThreadDetailsPanel } from './thread-details'
import { ThreadTitle } from './thread-title'
import { ToDecide } from './item-state'
import { StageChip } from './stage-chip'
import { ThreadBriefButton } from './thread-brief'
import { WaitingChip } from './waiting-chip'
import { SidePanel, useSidePanel } from './side-panel'

export type OpenThreadsSearch = {
	thread?: string
	show?: ThreadFilter
	// The place of the room it lists threads in.
	room?: PlaceType
}

const filters: Array<{ key: ThreadFilter | undefined; label: string }> = [
	{ key: undefined, label: 'All' },
	{ key: 'waiting', label: 'Waiting on you' },
	{ key: 'wrap', label: 'Ready to wrap' },
	{ key: 'quiet', label: 'Quiet' },
]

const emptyText: Record<ThreadFilter, string> = {
	waiting: 'Nothing waits on you.',
	wrap: 'No thread is ready to wrap.',
	quiet: 'No thread has gone quiet.',
}

export function OpenThreadsList({
	rows,
	now,
	search,
	myAuthor,
}: {
	rows: Array<ThreadRow>
	now: number
	search: OpenThreadsSearch
	myAuthor: string
}) {
	const open = rows.filter((row) => !row.closedAt)
	const rooms = [
		...new Set([
			...open.map((row) => row.place),
			...(search.room ? [search.room] : []),
		]),
	]
	const picked = rows.filter((row) => !search.room || row.place === search.room)
	const shown = picked.filter((row) => listedUnder(row, search.show, now))
	const closed = closedRows(picked, now).filter((row) => !shown.includes(row))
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
				<div className="flex flex-wrap items-center gap-1">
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
									picked.filter((row) => listedUnder(row, filter.key, now))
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
					<ThreadRowList
						rows={shown}
						now={now}
						selected={search.thread}
						className="border-y"
					/>
				) : (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						{!open.length
							? 'No open threads. Start one in an agent’s room, or take a message in any room to a thread.'
							: search.show
								? emptyText[search.show]
								: 'No open threads in this room.'}
					</p>
				)}
				{closed.length > 0 && (
					<ClosedThisWeek rows={closed} selected={search.thread} />
				)}
				<FavoursTray now={now} myAuthor={myAuthor} />
			</div>
		</section>
	)
}

function RoomPicker({
	rooms,
	room,
}: {
	rooms: Array<PlaceType>
	room: PlaceType | undefined
}) {
	const navigate = useNavigate()
	const label = usePlaceLabel()
	const items = [
		{ value: '', label: 'Any room' },
		...rooms.map((place) => ({ value: place, label: label(place) })),
	]
	return (
		<Select
			value={room ?? ''}
			onValueChange={(value) =>
				void navigate({
					to: '/threads',
					search: (prev) => ({
						...prev,
						room: (value as PlaceType | '') || undefined,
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

// The arrow keys move through the rows, and choosing one keeps the cursor
// on it.
function ThreadRowList({
	rows,
	now,
	selected,
	showRoom,
	className,
}: {
	rows: Array<ThreadRow>
	now: number
	selected: string | undefined
	showRoom?: boolean
	className: string
}) {
	const label = usePlaceLabel()
	return (
		<Toolbar orientation="vertical">
			<ul className={cn('bg-card divide-y', className)}>
				{rows.map((row) => (
					<ThreadRowItem
						key={row.root.id}
						row={row}
						now={now}
						selected={row.root.id === selected}
						room={showRoom === false ? null : label(row.place)}
					/>
				))}
			</ul>
		</Toolbar>
	)
}

function ThreadRowItem({
	row,
	now,
	selected,
	room,
}: {
	row: ThreadRow
	now: number
	selected: boolean
	// Null in a room's own list.
	room: string | null
}) {
	const quiet = !row.closedAt && isQuiet(row, now)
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
			<AgentAvatars agents={row.faces} />
			<div className="min-w-0 flex-1">
				<div className="flex items-baseline gap-2">
					<WaitingChip waiting={row.waitingOn} />
					<ToolbarLink
						render={<Link to="." search={withThread(row.root.id)} />}
						aria-current={selected || undefined}
						className="min-w-0 truncate text-sm font-semibold after:absolute after:inset-0"
					>
						{row.title}
					</ToolbarLink>
					<span className="text-muted-foreground text-meta ms-auto shrink-0">
						{shortWhen(row.lastAt)}
					</span>
				</div>
				<div className="text-muted-foreground text-meta mt-0.5 flex min-w-0 items-center gap-1.5">
					{room && <span className="truncate">{room}</span>}
					{row.project && <ProjectChip project={row.project} />}
					<StageChip
						stage={row.stage}
						finishedWhen={row.thread.brief.finishedWhen}
						segments
					/>
					<ToDecide count={row.thread.toDecide} />
					{row.closedAt && (
						<span className="shrink-0">{shortWhen(row.closedAt)}</span>
					)}
					{quiet && (
						<span
							className="bg-muted text-foreground shrink-0 rounded px-1.5 font-medium"
							data-testid="open-thread-quiet"
						>
							Quiet {plural(quietDays(row, now), 'day', 'days')}
						</span>
					)}
					{quiet && <CloseItButton root={row.root.id} />}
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
			// Tab leaves the list; Close thread is in the thread's address bar.
			tabIndex={-1}
			disabled={close.isPending}
			data-testid="open-thread-close"
			onClick={() => close.mutate(root)}
		>
			Close it?
		</button>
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
					{rows.map((row) => row.title).join(', ')}
				</span>
				<ChevronDown className="size-3.5 shrink-0 group-data-panel-open:rotate-180" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<ul className="mt-1.5 space-y-1 ps-5">
					{rows.map((row) => (
						<li key={row.root.id}>
							<Link
								to="."
								search={withThread(row.root.id)}
								aria-current={row.root.id === selected || undefined}
								className="text-muted-foreground hover:text-foreground aria-[current]:text-foreground text-meta flex gap-2"
								data-testid="open-threads-closed-item"
								data-key={row.root.id}
							>
								<span className="min-w-0 flex-1 truncate">{row.title}</span>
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

export function useOpenedLine(row: ThreadRow) {
	const { data: projects = [] } = useQuery(projectsQuery())
	const place = row.thread.source?.place ?? row.place
	return `Opened ${onDay(row.thread.at)} from ${placeLabel(place, projects)} · ${plural(row.replyCount + 1, 'message', 'messages')}`
}

// `children` are icons that go before Close thread.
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
			icon={<AgentAvatars agents={row.faces} size="sm" />}
			title={<ThreadTitle row={row} />}
			about={useOpenedLine(row)}
			menu={menu}
		>
			{row.project && (
				<span className="text-muted-foreground text-meta me-1">
					<ProjectChip project={row.project} />
				</span>
			)}
			<StageChip
				stage={row.stage}
				finishedWhen={row.thread.brief.finishedWhen}
			/>
			<ToDecide count={row.thread.toDecide} />
			<ThreadBriefButton row={row} />
			{row.thread.source && <SourceLink source={row.thread.source} />}
			{children}
			{!row.closedAt && (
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

// The message in a shared room the thread was taken from.
function SourceLink({ source }: { source: NonNullable<ThreadType['source']> }) {
	const label = `Where it began: ${source.excerpt}`
	return (
		<Button
			asChild
			variant="ghost"
			size="icon"
			title={label}
			data-testid="crew-dm-thread-source"
		>
			<Link {...placeLink(source.place)} hash={messageElementId(source.id)}>
				<span className="sr-only">{label}</span>
				<CornerUpLeft />
			</Link>
		</Button>
	)
}

// Where the sidebar fits beside the list and the thread (the `2xl` classes
// below). On a narrower screen it covers the thread.
const BESIDE_THREAD = '96rem'

// The selected thread, read and answered here as in its room.
export function OpenThreadPane({
	row,
	myAuthor,
}: {
	row: ThreadRow
	myAuthor: string
}) {
	const label = usePlaceLabel()
	const openInRoom = `Open in ${label(row.place)}`
	const [details, setDetails] = useSidePanel<'details'>(
		row.thread.toDecide > 0 ? 'details' : null,
		BESIDE_THREAD
	)
	return (
		<div className="relative flex min-h-0 flex-1">
			<div className="flex min-w-0 flex-1 flex-col">
				<ThreadAddressBar row={row}>
					<Button
						asChild
						variant="ghost"
						size="icon"
						title={openInRoom}
						data-testid="open-thread-in-room"
					>
						<Link {...placeLink(row.place)} search={withThread(row.root.id)}>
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
					<AddressBarButton
						label="Details"
						testId="open-thread-details"
						pressed={details !== null}
						onClick={() => setDetails(details ? null : 'details')}
					>
						<Info />
					</AddressBarButton>
				</ThreadAddressBar>
				<ThreadBody key={row.root.id} row={row} myAuthor={myAuthor} />
			</div>
			{details && (
				<div className="max-2xl:absolute max-2xl:inset-y-0 max-2xl:end-0 max-2xl:z-30 max-2xl:shadow-lg max-md:start-0 2xl:shrink-0">
					<ThreadDetailsPanel
						row={row}
						covers={!window.matchMedia(`(min-width: ${BESIDE_THREAD})`).matches}
						onClose={() => setDetails(null)}
					/>
				</div>
			)}
		</div>
	)
}

// "Threads in this room": its open threads and any closed one whose card
// still waits, newest activity first, then the ones closed this week.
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
	const open = rows.filter(stillOpen).toSorted(byLatest)
	const closed = closedRows(
		rows.filter((row) => !stillOpen(row)),
		now
	)
	return (
		<SidePanel
			title="Threads in this room"
			testId="crew-thread-list"
			onClose={onClose}
			bodyClassName="p-0"
		>
			{open.length ? (
				<ThreadRowList
					rows={open}
					now={now}
					selected={selected}
					showRoom={false}
					className="border-b"
				/>
			) : (
				<p className="text-muted-foreground px-4 py-6 text-sm">
					No open threads. Start one with +, or from a message.
				</p>
			)}
			{closed.length > 0 && (
				<ClosedThisWeek rows={closed} selected={selected} />
			)}
		</SidePanel>
	)
}

function usePlaceLabel() {
	const { data: projects = [] } = useQuery(projectsQuery())
	return (place: PlaceType) => placeLabel(place, projects)
}

// Favours collect here, under the threads: each as its chip, with who asked
// and where, linking to the note in its room.
function FavoursTray({ now, myAuthor }: { now: number; myAuthor: string }) {
	const { data } = useQuery(threadsQuery())
	const { data: projects = [] } = useQuery(projectsQuery())
	const favours = data ? favoursToday(data, now) : []
	if (!favours.length) return null
	return (
		<section className="border-t px-4 py-3" data-testid="open-threads-favours">
			<h2 className="text-muted-foreground text-meta mb-2 font-semibold">
				Favours today
			</h2>
			<ul className="space-y-3">
				{favours.map((favour) => (
					<li key={favour.root.id} className="space-y-1">
						<Link
							{...placeLink(favour.place)}
							search={withThread(favour.root.parent)}
							className="text-muted-foreground text-meta hover:text-foreground block truncate"
						>
							{displayName(favour.asker)} asked {displayName(favour.helper)} in{' '}
							{placeLabel(favour.place, projects)}: {threadTitle(favour.root)}
						</Link>
						<FavourChip root={favour.root.id} myAuthor={myAuthor} />
					</li>
				))}
			</ul>
		</section>
	)
}
