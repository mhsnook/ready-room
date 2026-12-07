import { createFileRoute, redirect } from '@tanstack/react-router'

const text = (value: unknown) => (typeof value === 'string' ? value : undefined)

// Settings opens on General. A link from when Settings was one page of every
// kind (`?kind=`) lands on the tab that now holds that kind.
export const Route = createFileRoute('/_admin/settings/')({
	beforeLoad: ({ location }) => {
		const { kind, owner, q } = location.search as Record<string, unknown>
		if (kind === 'document') {
			throw redirect({
				to: '/settings/documents',
				search: { owner: text(owner), q: text(q) },
				replace: true,
			})
		}
		if (kind === 'ritual') {
			throw redirect({
				to: '/settings/rituals',
				search: { owner: text(owner) },
				replace: true,
			})
		}
		if (!kind || kind === 'handbook' || kind === 'standard') {
			throw redirect({ to: '/settings/general', replace: true })
		}
		throw redirect({ to: '/settings/memories', search: true, replace: true })
	},
})
