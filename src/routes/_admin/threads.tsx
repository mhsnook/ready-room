import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { MessagesSquare } from 'lucide-react'
import { adminAuthor, isRoomKey, roomKeys } from '../../../shared/crew'
import { roomQuery, threadQuery } from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import {
	threadFilters,
	useThreadRows,
	type ThreadFilter,
} from '@/lib/open-threads'
import {
	OpenThreadPane,
	OpenThreadsList,
	type OpenThreadsSearch,
} from '@/components/crew/open-threads'

export const Route = createFileRoute('/_admin/threads')({
	validateSearch: (search: Record<string, unknown>): OpenThreadsSearch => ({
		...(typeof search.thread === 'string' && { thread: search.thread }),
		...(threadFilters.includes(search.show as ThreadFilter) && {
			show: search.show as ThreadFilter,
		}),
		...(typeof search.room === 'string' &&
			isRoomKey(search.room) && { room: search.room }),
	}),
	loader: ({ context }) =>
		Promise.all([
			...roomKeys.map((room) =>
				context.queryClient.ensureQueryData(threadQuery(room))
			),
			context.queryClient.ensureQueryData(roomQuery()),
			context.queryClient.ensureQueryData(projectsQuery()),
		]),
	component: OpenThreadsPage,
})

function OpenThreadsPage() {
	const { me } = Route.useRouteContext()
	const search = Route.useSearch()
	const myAuthor = adminAuthor(me.uid)
	const rows = useThreadRows(myAuthor)
	const now = useMinuteClock()
	const selected = rows.find((row) => row.root.id === search.thread)
	return (
		<div className="flex h-full min-h-0">
			<OpenThreadsList rows={rows} now={now} search={search} />
			<section
				aria-label="Thread"
				data-testid="open-thread-pane"
				data-key={search.thread}
				className={
					search.thread
						? 'bg-card flex min-w-0 flex-1 flex-col max-md:fixed max-md:inset-0 max-md:z-40'
						: 'bg-card hidden min-w-0 flex-1 flex-col md:flex'
				}
			>
				{selected ? (
					<OpenThreadPane
						key={selected.root.id}
						row={selected}
						myAuthor={myAuthor}
					/>
				) : (
					<div className="text-muted-foreground m-auto flex flex-col items-center gap-2 p-6 text-center text-sm">
						<MessagesSquare className="size-6" />
						{search.thread
							? 'This thread is not in the list any more.'
							: 'Pick a thread to read it here.'}
					</div>
				)}
			</section>
		</div>
	)
}

// Quiet days and the week's start move with the clock, not with the data.
function useMinuteClock() {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		const tick = setInterval(() => setNow(Date.now()), 60_000)
		return () => clearInterval(tick)
	}, [])
	return now
}
