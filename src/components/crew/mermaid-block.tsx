import { useState, type MouseEvent } from 'react'
import {
	keepPreviousData,
	queryOptions,
	useQuery,
	useQueryClient,
	type QueryClient,
} from '@tanstack/react-query'
import { Images, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/components/theme-provider'
import type { Mode } from '@/lib/theme'
import { sketchImageQuery } from '@/lib/crew'
import { asDataUrl, encode } from '@/lib/images'
import {
	withMinimumScale,
	failureReason,
	sketchNodes,
	sketchScreens,
	withPictures,
} from '@/lib/mermaid-sketches'
import { SketchViewer, type ViewerScreen } from './sketch-viewer'

let mermaidLoad: Promise<typeof import('mermaid').default> | null = null

// Mermaid is large, so it loads with the first diagram on the page. A load
// that failed is dropped, so the next diagram tries again.
const loadMermaid = () =>
	(mermaidLoad ??= import('mermaid').then(
		({ default: mermaid }) => mermaid,
		(error: unknown) => {
			mermaidLoad = null
			throw error
		}
	))

let drawings = 0

// initialize() is global, so drawings take turns: a drawing in the other
// theme must not set the config between this one's initialize and render.
let drawingQueue: Promise<unknown> = Promise.resolve()

function drawMermaid(source: string, mode: Mode) {
	const drawing = drawingQueue.then(() => drawOne(source, mode))
	drawingQueue = drawing.catch(() => {})
	return drawing
}

async function drawOne(source: string, mode: Mode) {
	const mermaid = await loadMermaid()
	// initialize() replaces the whole config, so every option goes in here;
	// render() reads whatever the last call set.
	mermaid.initialize({
		startOnLoad: false,
		securityLevel: 'strict',
		// Otherwise a failed render leaves Mermaid's own error drawing in
		// <body>, once for each redraw on focus.
		suppressErrorRendering: true,
		theme: mode === 'dark' ? 'dark' : 'neutral',
		// A gantt chart is laid out at this width, then scaled to fit, and
		// mermaid's own default of 1200 shrinks its text to half size in a
		// side panel. Full dates on its axis overlap at this width.
		gantt: { useWidth: 560, axisFormat: '%b %d' },
	})
	await mermaid.parse(source)
	// mermaid.render needs an element id no other drawing is using.
	const renderId = `mermaid-${++drawings}`
	return { svg: (await mermaid.render(renderId, source)).svg, renderId }
}

// A node drawn with `img: "sketch:41"` shows that sketch's picture. Mermaid
// measures an image by loading it, and the sketch's URL needs the admin's
// token, so each picture goes into the source as a small data URI.
const THUMBNAIL_WIDTH = 240
// A flow of sketches shrinks to fit no further than this, so its pictures
// and labels stay readable; past it, the diagram scrolls.
const MINIMUM_SCALE = 0.6

// A thumbnail is the same in either theme, so it is cached by sketch.
const thumbnailQuery = (id: number, queryClient: QueryClient) =>
	queryOptions({
		queryKey: ['crew', 'sketch', id, 'thumbnail'],
		queryFn: async () => {
			const { blob } = await queryClient.fetchQuery(sketchImageQuery(id))
			const bitmap = await createImageBitmap(blob)
			const scale = Math.min(1, THUMBNAIL_WIDTH / bitmap.width)
			try {
				return await asDataUrl(
					await encode(
						bitmap,
						Math.round(bitmap.width * scale),
						Math.round(bitmap.height * scale),
						'image/jpeg',
						0.82
					)
				)
			} finally {
				bitmap.close()
			}
		},
		staleTime: Infinity,
		retry: false,
	})

// A sketch that does not load draws grey, so the rest still draws.
async function withSketches(
	source: string,
	screens: Array<ViewerScreen>,
	queryClient: QueryClient
) {
	const loaded = await Promise.all(
		screens.map(async ({ id }) => {
			const picture = await queryClient
				.fetchQuery(thumbnailQuery(id, queryClient))
				.catch(() => null)
			return [id, picture] as const
		})
	)
	const pictures = new Map<number, string>()
	for (const [id, picture] of loaded) if (picture) pictures.set(id, picture)
	return {
		drawn: withPictures(source, pictures),
		missing: pictures.size < screens.length,
	}
}

// A ```mermaid block, such as a Roadmap's gantt chart. Agents write these
// as text the Worker cannot check, so one that fails shows its source.
export function MermaidBlock({ source }: { source: string }) {
	const mode = useTheme().resolvedTheme
	const queryClient = useQueryClient()
	const nodes = sketchNodes(source)
	const screens = sketchScreens(nodes)
	const [viewing, setViewing] = useState<number | null>(null)
	const diagram = useQuery({
		queryKey: ['mermaid', mode, source],
		placeholderData: keepPreviousData,
		queryFn: async () => {
			void loadMermaid().catch(() => {})
			const { drawn, missing } = await withSketches(
				source,
				screens,
				queryClient
			)
			const { svg, renderId } = await drawMermaid(drawn, mode)
			return {
				svg: screens.length ? withMinimumScale(svg, MINIMUM_SCALE) : svg,
				renderId,
				missing,
			}
		},
		// A diagram drawn with a missing picture draws again on the next mount
		// or focus, so a brief failure does not stick.
		staleTime: (query) => (query.state.data?.missing ? 0 : Infinity),
		// The app turns focus refetches off for every query.
		refetchOnWindowFocus: true,
		retry: false,
	})
	const openSketch = (event: MouseEvent) => {
		// An image node's group is classed by its shape (image-shape), not
		// "node" as other shapes are. Its id is
		// <render id>-flowchart-<node id>-<n>.
		const group = (event.target as Element).closest('g.nodes > g')
		const prefix = `${diagram.data?.renderId}-flowchart-`
		if (!group?.id.startsWith(prefix)) return
		const node = group.id.slice(prefix.length).replace(/-\d+$/, '')
		const id = nodes.find((sketch) => sketch.node === node)?.sketch
		const index = screens.findIndex((screen) => screen.id === id)
		if (index !== -1) setViewing(index)
	}

	if (diagram.isError) {
		return (
			<figure className="my-3 space-y-1" data-testid="crew-diagram-error">
				<figcaption className="text-warning-800 flex items-start gap-1.5 text-xs font-medium">
					<TriangleAlert className="mt-px size-3.5 shrink-0" />
					<span>
						This diagram could not be drawn, so here is its source.{' '}
						<span data-testid="crew-diagram-reason">
							{failureReason(diagram.error)}
						</span>
					</span>
				</figcaption>
				<pre className="bg-muted overflow-x-auto rounded p-2 text-xs">
					{source}
				</pre>
			</figure>
		)
	}
	return (
		<div className="my-3 space-y-1">
			{/* The "Page through" button below is the keyboard way to the same
			    screens, since a node inside Mermaid's SVG cannot take focus. */}
			{/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
			<figure
				className="overflow-x-auto [&_image]:cursor-pointer [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
				data-testid="crew-block"
				data-key="mermaid"
				aria-busy={diagram.isPending}
				onClick={screens.length ? openSketch : undefined}
				// Mermaid's strict mode sanitizes the SVG it returns.
				dangerouslySetInnerHTML={
					diagram.data ? { __html: diagram.data.svg } : undefined
				}
			/>
			{screens.length > 0 && (
				<>
					<Button
						size="sm"
						variant="ghost"
						className="text-muted-foreground h-7 px-2 shadow-none"
						onClick={() => setViewing(0)}
						data-testid="crew-diagram-screens"
					>
						<Images /> Page through {screens.length} screen
						{screens.length === 1 ? '' : 's'}
					</Button>
					<SketchViewer
						screens={screens}
						index={viewing}
						onIndex={setViewing}
					/>
				</>
			)}
		</div>
	)
}
