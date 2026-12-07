import { createFileRoute, notFound } from '@tanstack/react-router'
import { isRoomKey } from '../../../shared/crew'
import {
	charterQuery,
	commandQuery,
	githubLogQuery,
	painterStylesQuery,
	roomQuery,
	workspaceQuery,
} from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { ritualsQuery } from '@/lib/rituals'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'

export const Route = createFileRoute('/_admin/settings/agents/$agent')({
	params: {
		parse: ({ agent }) => {
			if (!isRoomKey(agent)) throw notFound()
			return { agent }
		},
	},
	loader: ({ context, params }) =>
		Promise.all([
			context.queryClient.ensureQueryData(roomQuery()),
			context.queryClient.ensureQueryData(charterQuery(params.agent)),
			context.queryClient.ensureQueryData(workspaceQuery(params.agent)),
			context.queryClient.ensureQueryData(ritualsQuery()),
			context.queryClient.ensureQueryData(projectsQuery()),
			...(params.agent === 'product-1'
				? [context.queryClient.prefetchQuery(githubLogQuery())]
				: []),
			...(params.agent === 'command-1'
				? [context.queryClient.ensureQueryData(commandQuery())]
				: []),
			...(params.agent === 'product-2'
				? [context.queryClient.ensureQueryData(painterStylesQuery())]
				: []),
		]),
	component: AgentSettings,
})

// An agent's room's details at full width: what the admin tells it.
function AgentSettings() {
	const { agent } = Route.useParams()
	return <DetailsPage sections={useDetailsSections(agent)} />
}
