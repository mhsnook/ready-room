import { Suspense } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Loader } from '@/components/ui/loader'
import { projectPlace, type ProjectType } from '../../../shared/crew'
import { charterQuery, githubLogQuery } from '@/lib/crew'
import { focusQuery } from '@/lib/focus'
import { projectsQuery } from '@/lib/projects'
import { parkedQuery } from '@/lib/rituals'
import { standardsQuery } from '@/lib/standards'
import { dataReadersQuery } from '@/lib/project-data'
import { sharedRoomLoader } from '@/lib/shared-room'
import { CREW } from '@/lib/documents'
import { ProjectDataForm } from '@/components/project-data-form'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'

export const Route = createFileRoute('/_admin/settings/projects/$key')({
	loader: async ({ context, params }) => {
		const projects = await context.queryClient.ensureQueryData(projectsQuery())
		if (!projects.some((project) => project.key === params.key)) {
			throw notFound()
		}
		const { queryClient } = context
		await Promise.all([
			sharedRoomLoader(queryClient, projectPlace(params.key)),
			queryClient.ensureQueryData(dataReadersQuery()),
			queryClient.ensureQueryData(focusQuery()),
			queryClient.ensureQueryData(charterQuery(projectPlace(params.key))),
			queryClient.ensureQueryData(standardsQuery()),
			queryClient.ensureQueryData(parkedQuery()),
			queryClient.prefetchQuery(githubLogQuery()),
		])
	},
	component: ProjectSettings,
})

// A project's details at full width, with its database reader, which the
// room's details leave to the Projects page.
function ProjectSettings() {
	const { key } = Route.useParams()
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const project = projects.find((item) => item.key === key)
	if (!project) throw notFound()
	return <ProjectPage key={key} project={project} />
}

function ProjectPage({ project }: { project: ProjectType }) {
	const sections = useDetailsSections(CREW, project)
	return (
		<DetailsPage
			sections={[
				...sections,
				{
					key: 'reader',
					title: 'Database reader',
					content: (
						<Suspense fallback={<Loader className="mx-auto my-6 opacity-50" />}>
							<ProjectDataForm project={project} />
						</Suspense>
					),
				},
			]}
		/>
	)
}
