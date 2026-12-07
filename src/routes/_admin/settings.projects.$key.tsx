import { createFileRoute, Navigate, notFound } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import type { ProjectType } from '../../../shared/crew'
import { projectsQuery } from '@/lib/projects'
import { detailsLoader } from '@/lib/details'
import { CREW } from '@/lib/documents'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'

export const Route = createFileRoute('/_admin/settings/projects/$key')({
	loader: async ({ context, params }) => {
		const projects = await context.queryClient.ensureQueryData(projectsQuery())
		const project = projects.find((item) => item.key === params.key)
		if (!project) throw notFound()
		await detailsLoader(context.queryClient, CREW, project)
	},
	component: ProjectSettings,
})

function ProjectSettings() {
	const { key } = Route.useParams()
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const project = projects.find((item) => item.key === key)
	// Removed from its own form, or from another tab.
	if (!project) return <Navigate to="/settings/projects" replace />
	return <ProjectPage key={key} project={project} />
}

// A project's details at full width, with its form and database reader.
function ProjectPage({ project }: { project: ProjectType }) {
	return (
		<DetailsPage sections={useDetailsSections(CREW, project, { page: true })} />
	)
}
