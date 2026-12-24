import { createFileRoute } from '@tanstack/react-router'
import { MessagesSquare } from 'lucide-react'
import { adminAuthor, isPlace } from '../../../shared/crew'
import { validateThreadSearch } from '@/lib/room-tabs'
import { ensureThreadListed, roomQuery, threadsQuery } from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { parkedQuery } from '@/lib/rituals'
import {
	threadFilters,
	useMinuteClock,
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
		...validateThreadSearch(search),
		...(threadFilters.includes(search.show as ThreadFilter) && {
			show: search.show as ThreadFilter,
		}),
		...(isPlace(search.room) && { room: search.room }),
	}),
	loaderDeps: ({ search }) => ({ thread: search.thread }),
	loader: ({ context, deps }) =>
		Promise.all([
			deps.thread
				? ensureThreadListed(context.queryClient, deps.thread)
				: context.queryClient.ensureQueryData(threadsQuery()),
			context.queryClient.ensureQueryData(roomQuery()),
			context.queryClient.ensureQueryData(parkedQuery()),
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
			<OpenThreadsList
				rows={rows}
				now={now}
				search={search}
				myAuthor={myAuthor}
			/>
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
							? 'There is no such thread.'
							: 'Pick a thread to read it here.'}
					</div>
				)}
			</section>
		</div>
	)
}
