import { createFileRoute, Outlet } from '@tanstack/react-router'
import { meQuery } from '@/lib/session'
import { documentsQuery, useCrewLive } from '@/lib/crew'
import { CrewSidebar } from '@/components/crew/crew-sidebar'
import { MeetingBanner } from '@/components/crew/meeting-banner'
import { DocumentDialog } from '@/components/crew/document-dialog'

// `doc` is the id of the document open in the dialog, over any page.
type DocumentSearch = { doc?: number }

export const Route = createFileRoute('/_admin')({
	validateSearch: (search: Record<string, unknown>): DocumentSearch =>
		Number.isInteger(search.doc) ? { doc: search.doc as number } : {},
	beforeLoad: async ({ context }) => ({
		me: await context.queryClient.ensureQueryData(meQuery()),
	}),
	loader: ({ context }) =>
		context.queryClient.ensureQueryData(documentsQuery()),
	component: CrewLayout,
})

function CrewLayout() {
	return (
		<div className="flex h-dvh">
			<CrewLive />
			<aside className="bg-chrome hidden w-61 shrink-0 md:block">
				<CrewSidebar />
			</aside>
			<main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
				<MeetingBanner />
				<Outlet />
			</main>
			<DocumentDialog />
		</div>
	)
}

function CrewLive() {
	useCrewLive()
	return null
}
