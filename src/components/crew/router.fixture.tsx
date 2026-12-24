import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Renders what holds a link, on a page of the app, with these queries
// answered.
export async function renderOnPage(
	children: ReactNode,
	answered: ReadonlyArray<readonly [ReadonlyArray<unknown>, unknown]> = []
) {
	const root = createRootRoute()
	const admin = createRoute({ getParentRoute: () => root, id: '_admin' })
	const page = createRoute({
		getParentRoute: () => admin,
		path: '/',
		component: () => children,
	})
	const router = createRouter({
		routeTree: root.addChildren([admin.addChildren([page])]),
		history: createMemoryHistory({ initialEntries: ['/'] }),
	})
	await router.load()
	const queries = new QueryClient()
	for (const [key, data] of answered) queries.setQueryData([...key], data)
	return renderToStaticMarkup(
		<QueryClientProvider client={queries}>
			<RouterProvider router={router as never} />
		</QueryClientProvider>
	)
}

export const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
