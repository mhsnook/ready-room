// A Mermaid node drawn with `img: "sketch:41"` shows that sketch's picture.
// These read the sketch nodes out of a diagram's source and put pictures in
// their place, before Mermaid draws it.

export type SketchNode = {
	node: string
	sketch: number
	title: string
	width?: number
	height?: number
}

const SKETCH_IMG = /img:\s*"sketch:(\d+)"/g
// An id may hold single hyphens, but "a---b@{" is a link to b.
const NODE_START = /([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*)@\{/g
const QUOTED = /"((?:[^"\\]|\\.)*)"/g

type NodeData = { id: string; start: number; end: number; body: string }

// Each `id@{ … }` outside a %% comment, to its closing brace. A label may
// hold a "}", so a brace inside quotes does not close it.
function nodeData(source: string): Array<NodeData> {
	const nodes: Array<NodeData> = []
	for (const match of source.matchAll(NODE_START)) {
		const lineStart = source.lastIndexOf('\n', match.index) + 1
		if (/^\s*%%/.test(source.slice(lineStart, match.index + 1))) continue
		const open = match.index + match[0].length
		let quoted = false
		let end = open
		for (; end < source.length; end++) {
			const char = source[end]
			if (quoted && char === '\\') end++
			else if (char === '"') quoted = !quoted
			else if (!quoted && char === '}') break
		}
		nodes.push({
			id: match[1],
			start: match.index,
			end,
			body: source.slice(open, end),
		})
	}
	return nodes
}

// A size key's value, quoted or not. Other quoted text, such as a label
// that says "w: 2", is not read.
const size = (body: string, name: string) => {
	const bare = body.replace(QUOTED, (_whole, inner: string) =>
		/^\d+(\.\d+)?$/.test(inner) ? inner : '""'
	)
	const value = new RegExp(`(?:^|[\\s,{])${name}:\\s*(\\d+(?:\\.\\d+)?)`).exec(
		bare
	)?.[1]
	return value ? Number(value) : undefined
}

function nodeAt(
	nodes: ReadonlyArray<NodeData>,
	index: number,
	sketch: number
): SketchNode | null {
	const node = nodes.find(({ start, end }) => start < index && index < end)
	if (!node) return null
	const label = /label:\s*"((?:[^"\\]|\\.)*)"/.exec(node.body)?.[1]
	return {
		node: node.id,
		sketch,
		title: label?.replace(/\\(.)/g, '$1') || `Sketch ${sketch}`,
		width: size(node.body, 'w'),
		height: size(node.body, 'h'),
	}
}

// The sketch nodes, in the order the source names them.
export function sketchNodes(source: string): Array<SketchNode> {
	const nodes = nodeData(source)
	return [...source.matchAll(SKETCH_IMG)].flatMap(
		(match) => nodeAt(nodes, match.index, Number(match[1])) ?? []
	)
}

// The sketches a diagram shows, each once, in the order the source names
// them.
export function sketchScreens(nodes: ReadonlyArray<SketchNode>) {
	const screens = new Map<number, { id: number; title: string }>()
	for (const { sketch, title } of nodes) {
		if (!screens.has(sketch)) screens.set(sketch, { id: sketch, title })
	}
	return [...screens.values()]
}

// A grey picture the size the node asks for, for a sketch that did not
// load. Mermaid sizes the node from the picture, so a wrong shape squashes it.
export const missingPicture = (width = 240, height = 150) =>
	'data:image/svg+xml,' +
	encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#d4d4d4"/></svg>`
	)

// Every `img: "sketch:N"` becomes its picture, or a grey one: Mermaid fails
// the whole diagram on one picture it cannot decode, such as "sketch:N".
export function withPictures(
	source: string,
	pictures: ReadonlyMap<number, string>
) {
	const nodes = nodeData(source)
	return source.replace(SKETCH_IMG, (_whole, id: string, index: number) => {
		const node = nodeAt(nodes, index, Number(id))
		const picture =
			pictures.get(Number(id)) ?? missingPicture(node?.width, node?.height)
		return `img: "${picture}"`
	})
}

const MAX_REASON = 200

const clip = (text: string) =>
	text.length > MAX_REASON ? `${text.slice(0, MAX_REASON - 1)}…` : text

// One line on why a diagram did not draw, for the reader above its source.
export function failureReason(error: unknown): string {
	const { name, message } =
		error instanceof Error || error instanceof DOMException
			? error
			: { name: '', message: typeof error === 'string' ? error : '' }
	if (/dynamically imported module|importing a module script/i.test(message)) {
		return 'The diagram drawer did not load, probably because the app was updated. Reload the page to try again.'
	}
	if (name === 'EncodingError') return 'One of its pictures could not be read.'
	// Mermaid's line numbers run one past the block's own, so the reason
	// quotes the text it stopped at instead.
	const parse = /^(?:Parse|Lexical) error on line \d+[:.]\s*(.*)/.exec(
		message.trim()
	)
	if (parse) {
		const lines = message.trim().split('\n')
		const near = lines[1]
			?.replace(/^\.\.\./, '')
			.trim()
			.slice(-40)
		const expected =
			lines.find((line) => line.startsWith('Expecting')) || parse[1].trim()
		return clip(
			`Mermaid could not read it${near ? ` at "${near}"` : ''}${expected ? `. ${expected}` : '.'}`
		)
	}
	const first = message.split('\n').find((line) => line.trim())
	return first ? clip(first.trim()) : 'Mermaid gave no reason.'
}

// Mermaid sizes a diagram to fit its container, which shrinks a flow of
// sketches in a side panel to slivers. This stops it at `scale` of the size
// its source asked for, and the figure scrolls past that.
export function withMinimumScale(svg: string, scale: number) {
	const width = /<svg[^>]*\bviewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"/.exec(
		svg
	)?.[1]
	if (!width) return svg
	const minimum = `min-width: ${Math.round(Number(width) * scale)}px;`
	const root = /<svg[^>]*>/.exec(svg)?.[0] ?? ''
	const styled = /\sstyle="/.test(root)
		? root.replace(/\sstyle="/, ` style="${minimum} `)
		: root.replace(/^<svg/, `<svg style="${minimum}"`)
	return svg.replace(root, () => styled)
}
