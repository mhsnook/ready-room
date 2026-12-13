import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ProjectForm } from '@/components/project-form'

export const Route = createFileRoute('/_admin/settings/projects/new')({
	component: NewProject,
})

function NewProject() {
	const navigate = useNavigate()
	return (
		<div className="max-w-2xl">
			<ProjectForm
				project={null}
				onAdded={(project) =>
					void navigate({
						to: '/settings/projects/$key',
						params: { key: project.key },
					})
				}
			/>
		</div>
	)
}
