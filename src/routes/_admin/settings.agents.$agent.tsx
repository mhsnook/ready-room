import { createFileRoute, notFound } from '@tanstack/react-router'
import { isRoomKey } from '../../../shared/crew'
import { detailsLoader } from '@/lib/details'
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
		detailsLoader(context.queryClient, params.agent),
	component: AgentSettings,
})

// An agent's room's details at full width: what the admin tells it.
function AgentSettings() {
	const { agent } = Route.useParams()
	return <DetailsPage sections={useDetailsSections(agent)} />
}
