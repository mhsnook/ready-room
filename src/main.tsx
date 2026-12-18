import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import {
	MutationCache,
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from '@tanstack/react-query'
import { ThemeProvider } from '@/components/theme-provider'
import { Loader } from '@/components/ui/loader'
import { RouteError } from './components/route-error'
import { SignedOutError } from './lib/api'
import { revokePictureUrls } from './lib/crew'
import { routeTree } from './routeTree.gen'

import './styles.css'

// A reload lets Access sign the admin in again. If the Worker still refuses
// the fresh session, another reload cannot help, so the error stays on
// screen instead of reloading for ever.
const RELOADED_AT = 'signed-out-reload-at'
const reloadWhenSignedOut = (error: Error) => {
	if (!(error instanceof SignedOutError)) return
	const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0)
	if (Date.now() - last < 60_000) return
	sessionStorage.setItem(RELOADED_AT, String(Date.now()))
	window.location.reload()
}
// A tab left open across a deploy asks for chunks the new build no longer
// serves, so a route it has not visited yet cannot load until a reload.
const CHUNK_RELOADED_AT = 'stale-chunk-reload-at'
window.addEventListener('vite:preloadError', (event) => {
	const last = Number(sessionStorage.getItem(CHUNK_RELOADED_AT) ?? 0)
	if (Date.now() - last < 60_000) return
	sessionStorage.setItem(CHUNK_RELOADED_AT, String(Date.now()))
	event.preventDefault()
	window.location.reload()
})

const queryClient = new QueryClient({
	queryCache: new QueryCache({ onError: reloadWhenSignedOut }),
	mutationCache: new MutationCache({ onError: reloadWhenSignedOut }),
	defaultOptions: {
		queries: { staleTime: 60_000, refetchOnWindowFocus: false },
	},
})
revokePictureUrls(queryClient)

const router = createRouter({
	routeTree,
	context: { queryClient },
	defaultPreload: 'intent',
	defaultPendingComponent: () => (
		<Loader size={48} className="mt-20 opacity-50" />
	),
	defaultErrorComponent: RouteError,
})

declare module '@tanstack/react-router' {
	interface Register {
		router: typeof router
	}
}

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ThemeProvider>
			<QueryClientProvider client={queryClient}>
				<RouterProvider router={router} />
			</QueryClientProvider>
		</ThemeProvider>
	</StrictMode>
)
