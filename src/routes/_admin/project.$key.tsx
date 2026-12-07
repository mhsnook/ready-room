import { createFileRoute, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectPlace } from '../../../shared/crew'
import { markSeen } from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { validateThreadSearch } from '@/lib/room-tabs'
import { sharedRoomLoader } from '@/lib/shared-room'
import { SharedRoom } from '@/components/crew/shared-room'

export const Route = createFileRoute('/_admin/project/$key')({
	validateSearch: validateThreadSearch,
	loader: async ({ context, params }) => {
		const projects = await context.queryClient.ensureQueryData(projectsQuery())
		if (!projects.some((project) => project.key === params.key)) {
			throw notFound()
		}
		await sharedRoomLoader(context.queryClient, projectPlace(params.key))
	},
	onEnter: ({ context, params }) =>
		void markSeen(context.queryClient, projectPlace(params.key), false),
	onLeave: ({ context, params }) =>
		void markSeen(context.queryClient, projectPlace(params.key), true),
	component: ProjectRoomPage,
})

function ProjectRoomPage() {
	const { me } = Route.useRouteContext()
	const { thread } = Route.useSearch()
	const { key } = Route.useParams()
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const project = projects.find((project) => project.key === key)
	return (
		// A key per project, so the "New since" line starts again in each room.
		<SharedRoom
			key={key}
			place={projectPlace(key)}
			project={project ?? null}
			name={project?.name ?? key}
			about={`Everything about ${project?.name ?? key}.`}
			uid={me.uid}
			selected={thread}
		/>
	)
}
