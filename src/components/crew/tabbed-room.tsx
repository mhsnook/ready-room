import { Activity, useEffect, type ReactNode } from 'react'
import {
	Info,
	MessageSquare,
	MessageSquarePlus,
	MessagesSquare,
} from 'lucide-react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
	startsNoThread,
	type CrewMessageType,
	type PlaceType,
} from '../../../shared/crew'
import { useIsMobile } from '@/hooks/use-mobile'
import { favoursByRoot, threadsQuery, useStatuses } from '@/lib/crew'
import { threadCounts, threadsIn, type ThreadRow } from '@/lib/open-threads'
import {
	hideTab,
	NEW_THREAD,
	showTab,
	useTabRows,
	withThread,
} from '@/lib/room-tabs'
import { ProjectFavicon } from './crew-parts'
import { CountPills } from './crew-sidebar'
import { AddressBarButton } from './address-bar'
import { ThreadBody, ThreadFooter, useOpenThread } from './dm-thread'
import { RoomThreadList, ThreadAddressBar } from './open-threads'
import { SidePanelSlot, useSidePanel } from './side-panel'
import { TabStrip, type TabItem } from './tab-strip'
import { ThreadDetailsPanel } from './thread-details'

// The admin's threads in a room, and what goes under each of its messages
// in General: the thread it starts, or `start` to start one. A GitHub line
// gets only the thread a ritual opened under it.
export function useRoomThreads(
	place: PlaceType,
	myAuthor: string,
	start: (message: CrewMessageType) => ReactNode
) {
	const statuses = useStatuses()
	const { data: rows } = useSuspenseQuery({
		...threadsQuery(),
		select: (list) => threadsIn(place, list, myAuthor, statuses),
	})
	const { data: favours } = useSuspenseQuery({
		...threadsQuery(),
		select: favoursByRoot,
	})
	const byRoot = new Map(rows.map((row) => [row.root.id, row]))
	const messageExtra = (message: CrewMessageType) => {
		const row = byRoot.get(message.id)
		if (row) return <ThreadFooter row={row} />
		if (favours.has(message.id) || startsNoThread(message)) return null
		return start(message)
	}
	return { rows, messageExtra }
}

// A room as tabs: General, and a tab for each of the admin's threads in it.
// Each tab is a page, its conversation with a sidebar of its own.
export function TabbedRoom({
	place,
	label,
	favicon,
	rows,
	selected,
	myAuthor,
	newThread,
	details,
	children,
}: {
	place: PlaceType
	label: string
	// General's.
	favicon: ReactNode
	// The admin's threads in the room.
	rows: Array<ThreadRow>
	// The selected tab's thread, or NEW_THREAD; without it, General.
	selected: string | undefined
	myAuthor: string
	// Where the tab + starts a thread, in a room that has it.
	newThread?: { label: string; pane: ReactNode }
	// General's sidebar.
	details?: (onClose: () => void) => ReactNode
	// General's conversation and compose bar.
	children: ReactNode
}) {
	const [chosenPanel, setChosenPanel] = useSidePanel<'details' | 'threads'>(
		'details'
	)
	// A link to an item opens the sidebar on it, until the admin picks a panel.
	const { item } = useSearch({ strict: false })
	const navigate = useNavigate()
	const isMobile = useIsMobile()
	const panel = item ? 'details' : chosenPanel
	const setPanel = (next: typeof chosenPanel) => {
		setChosenPanel(next)
		if (item) {
			void navigate({
				to: '.',
				search: (prev) => ({ ...prev, item: undefined }),
				replace: true,
			})
		}
	}
	const isNew = !!newThread && selected === NEW_THREAD
	const openThread = useOpenThread()
	const selectedRow = rows.find((row) => row.root.id === selected)
	const tabRows = useTabRows(rows, selected ?? null)
	const counts = threadCounts(rows)
	useEffect(() => {
		if (selected && selected !== NEW_THREAD) showTab(selected)
	}, [selected])

	const togglePanel = (which: 'details' | 'threads') =>
		setPanel(panel === which ? null : which)
	const closePanel = () => setPanel(null)
	const sidebar = !selected
		? details?.(closePanel)
		: selectedRow && (
				<ThreadDetailsPanel
					row={selectedRow}
					shownItem={item}
					covers={isMobile}
					onClose={closePanel}
				/>
			)
	const side =
		panel === 'threads' ? (
			<RoomThreadList rows={rows} selected={selected} onClose={closePanel} />
		) : (
			panel === 'details' && sidebar
		)

	const tabs: Array<TabItem> = [
		{
			key: 'general',
			search: withThread(null),
			title: 'General',
			favicon,
			selected: !selected,
		},
		...tabRows.map(
			(row): TabItem => ({
				key: row.root.id,
				search: withThread(row.root.id),
				title: row.title,
				favicon: row.project ? (
					<ProjectFavicon project={row.project} />
				) : (
					<MessageSquare className="text-chrome-muted" />
				),
				selected: row.root.id === selected,
				dot: tabDot(row),
				onDismiss: () => {
					hideTab(row)
					if (row.root.id === selected) openThread(place, null)
				},
			})
		),
		...(isNew
			? [
					{
						key: NEW_THREAD,
						search: withThread(NEW_THREAD),
						title: 'New thread',
						favicon: <MessageSquarePlus className="text-muted-foreground" />,
						selected: true,
						onDismiss: () => openThread(place, null),
					},
				]
			: []),
	]

	return (
		<div className="flex h-full min-h-0 flex-col bg-neutral-50">
			<TabStrip
				label={label}
				tabs={tabs}
				newTab={
					newThread && {
						label: newThread.label,
						search: withThread(NEW_THREAD),
					}
				}
				actions={
					<>
						<AddressBarButton
							label="Threads in this room"
							testId="threads-button"
							pressed={panel === 'threads'}
							className={stripButton}
							onClick={() => togglePanel('threads')}
						>
							<MessagesSquare />
							<CountPills
								unread={counts.unread}
								open={counts.open}
								testId="threads"
							/>
						</AddressBarButton>
						{sidebar && (
							<AddressBarButton
								label="Details"
								testId="details-button"
								pressed={panel === 'details'}
								className={stripButton}
								onClick={() => togglePanel('details')}
							>
								<Info />
							</AddressBarButton>
						)}
					</>
				}
			/>
			<div className="flex min-h-0 flex-1">
				<Activity mode={selected ? 'hidden' : 'visible'}>
					<section
						aria-label="General"
						className="@container flex min-w-0 flex-1 flex-col"
					>
						{children}
					</section>
				</Activity>
				{selected && (
					<section
						aria-label="Thread"
						data-testid="crew-dm-thread"
						data-key={selected}
						className="flex min-w-0 flex-1 flex-col"
					>
						{isNew ? (
							newThread.pane
						) : selectedRow ? (
							<>
								<ThreadAddressBar row={selectedRow} menu={false} />
								<ThreadBody
									key={selected}
									row={selectedRow}
									myAuthor={myAuthor}
								/>
							</>
						) : (
							<p className="text-muted-foreground m-auto p-6 text-sm">
								This thread is not in this room.
							</p>
						)}
					</section>
				)}
				{side && <SidePanelSlot>{side}</SidePanelSlot>}
			</div>
		</div>
	)
}

const stripButton =
	'text-chrome-foreground hover:bg-chrome-active hover:text-chrome-foreground aria-pressed:bg-chrome-active aria-pressed:text-chrome-accent'

// The waiting chip's state as the tab's dot, else the unread dot.
function tabDot(row: ThreadRow): TabItem['dot'] {
	if (row.waitingOn.state === 'you') return 'waiting'
	if (row.waitingOn.state === 'working') return 'working'
	return row.unread ? 'unread' : null
}
