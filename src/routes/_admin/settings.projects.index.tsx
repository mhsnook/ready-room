import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { projectsQuery } from '@/lib/projects'

export const Route = createFileRoute('/_admin/settings/projects/')({
	beforeLoad: async ({ context }) => {
		const [first] = await context.queryClient.ensureQueryData(projectsQuery())
		if (first) {
			throw redirect({
				to: '/settings/projects/$key',
				params: { key: first.key },
				replace: true,
			})
		}
	},
	component: NoProjects,
})

function NoProjects() {
	return (
		<p className="text-muted-foreground text-sm">
			No projects yet.{' '}
			<Link
				to="/settings/projects/new"
				className="underline underline-offset-2"
			>
				Add the first one
			</Link>
			.
		</p>
	)
}
