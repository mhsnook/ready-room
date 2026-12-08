import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { crewKeys, displayName } from '../../../shared/crew'
import { AgentAvatar } from '@/components/crew/crew-parts'
import { PickerRow, pickerLink } from '@/components/crew/settings-picker'

export const Route = createFileRoute('/_admin/settings/agents')({
	component: AgentsTab,
})

function AgentsTab() {
	return (
		<div className="space-y-6">
			<PickerRow label="Agents">
				{crewKeys.map((agent) => (
					<Link
						key={agent}
						to="/settings/agents/$agent"
						params={{ agent }}
						className={pickerLink}
						data-testid="settings-agent"
						data-key={agent}
					>
						<AgentAvatar agent={agent} size="xs" />
						{displayName(agent)}
					</Link>
				))}
			</PickerRow>
			<Outlet />
		</div>
	)
}
