import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectsQuery } from '@/lib/projects'
import { MobileSidebarButton } from '@/components/crew/crew-sidebar'
import { ProjectDataForm } from '@/components/project-data-form'
import { ProjectForm } from '@/components/project-form'
import { dataReadersQuery } from '@/lib/project-data'

export const Route = createFileRoute('/_admin/projects')({
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(projectsQuery()),
			context.queryClient.ensureQueryData(dataReadersQuery()),
		]),
	component: ProjectsPage,
})

function ProjectsPage() {
	const { data: projects } = useSuspenseQuery(projectsQuery())

	return (
		<div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
			<div className="flex items-end gap-4">
				<MobileSidebarButton />
				<div>
					<h1 className="text-2xl font-semibold">Projects</h1>
					<p className="text-muted-foreground text-sm">
						The apps you build. Every agent reads these at the start of every
						run.
					</p>
				</div>
			</div>
			<ul className="space-y-4">
				{projects.map((project) => (
					<li
						key={project.key}
						id={project.key}
						className="scroll-mt-4 space-y-2"
					>
						<ProjectForm project={project} />
						<ProjectDataForm project={project} />
					</li>
				))}
				<li>
					<ProjectForm project={null} />
				</li>
			</ul>
		</div>
	)
}
