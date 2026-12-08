import { createFileRoute, redirect } from '@tanstack/react-router'
import { crewKeys } from '../../../shared/crew'

export const Route = createFileRoute('/_admin/settings/agents/')({
	beforeLoad: () => {
		throw redirect({
			to: '/settings/agents/$agent',
			params: { agent: crewKeys[0] },
			replace: true,
		})
	},
})
