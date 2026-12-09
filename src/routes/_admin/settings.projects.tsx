import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { projectsQuery } from '@/lib/projects'
import { ProjectAvatar } from '@/components/crew/crew-parts'
import { PickerRow, pickerLink } from '@/components/crew/settings-picker'

export const Route = createFileRoute('/_admin/settings/projects')({
	loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery()),
	component: ProjectsTab,
})

function ProjectsTab() {
	const { data: projects } = useSuspenseQuery(projectsQuery())
	return (
		<div className="space-y-6">
			<PickerRow label="Projects">
				{projects.map((project) => (
					<Link
						key={project.key}
						to="/settings/projects/$key"
						params={{ key: project.key }}
						className={pickerLink}
						data-testid="settings-project"
						data-key={project.key}
					>
						<ProjectAvatar project={project} size="xs" />
						{project.name}
					</Link>
				))}
				<Link
					to="/settings/projects/new"
					className={pickerLink}
					data-testid="settings-project-new"
				>
					<Plus className="size-4" />
					New project
				</Link>
			</PickerRow>
			<Outlet />
		</div>
	)
}
