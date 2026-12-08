import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { crewKeys, displayName } from '../../../shared/crew'
import { projectsQuery } from '@/lib/projects'
import { ritualsQuery } from '@/lib/rituals'
import { RitualList } from '@/components/crew/rituals-panel'
import { OwnerFilter } from '@/components/crew/settings-picker'

type RitualsSearch = { owner?: string }

const agents = [
	{ value: '', label: 'Everyone' },
	...crewKeys.map((agent) => ({ value: agent, label: displayName(agent) })),
]

export const Route = createFileRoute('/_admin/settings/rituals')({
	validateSearch: (search: Record<string, unknown>): RitualsSearch => ({
		owner: typeof search.owner === 'string' ? search.owner : undefined,
	}),
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(ritualsQuery()),
			context.queryClient.ensureQueryData(projectsQuery()),
		]),
	component: RitualsTab,
})

// Every agent's rituals in one list. Each also shows on its agent's page.
function RitualsTab() {
	const { owner } = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const { data: rituals } = useSuspenseQuery(ritualsQuery())
	return (
		<div className="max-w-3xl space-y-5">
			<OwnerFilter
				value={owner}
				options={agents}
				onChange={(next) =>
					void navigate({ search: { owner: next }, replace: true })
				}
			/>
			<RitualList
				rituals={rituals.filter((ritual) => !owner || ritual.agent === owner)}
			/>
		</div>
	)
}
