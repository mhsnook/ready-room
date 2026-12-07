import { createFileRoute, redirect } from '@tanstack/react-router'

// `/settings` was one page of every kind; its links still land on the tab
// that now holds what they asked for.
export const Route = createFileRoute('/_admin/settings/')({
	beforeLoad: ({ location }) => {
		const kind = (location.search as { kind?: unknown }).kind
		if (kind === 'handbook' || kind === 'standard') {
			throw redirect({ to: '/settings/general', replace: true })
		}
		throw redirect({ to: '/settings/memories', search: true, replace: true })
	},
})
