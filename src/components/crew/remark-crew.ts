import type { PhrasingContent, Root } from 'mdast'
import { SKIP, visit } from 'unist-util-visit'
import { isBlockKind, type BlockKind } from '../../../shared/blocks'
import { parseItemRef } from '../../../shared/item-outcomes'
import { githubHref, itemHref } from '../../lib/refs'

interface CrewBlock {
	type: 'crewBlock'
	data: {
		hName: 'figure'
		hProperties: { dataBlock: BlockKind | 'mermaid'; dataSource: string }
	}
}

declare module 'mdast' {
	interface RootContentMap {
		crewBlock: CrewBlock
	}
}

const mention = /(^|\s)(@[A-Za-z][\w-]*)/g
// "#854", "sunlo#854" or "owner/name#854", but not "&#854;" or a URL's
// "/#854". A word before the "#" that is no project's key, as in "a#854",
// or a path that is no listed repository, as in "docs/notes.md#3", leaves
// the whole match as text.
const issueRef = /(^|[^\w&#/.-])((?:(?:[\w.-]+\/)?[\w.-]+)?#\d+)(?![\w-])/g

// "p#41", an item a closed pull request left. It goes before issueRef, so no
// project can take the key "p".
const itemReference = /(^|[^\w&#/.-])(p#\d+)(?![\w-])/gi

// A fenced block in a component's language, or in mermaid, becomes a
// <figure> that CrewText draws as that component, an @mention in prose
// renders bold, "#854" or "sunlo#854" becomes a link to that issue or
// pull request, "p#41" a link to that item, and a `doc:` link alone in its paragraph or list item is
// marked a block, for CrewText to draw as a chip. `projects` are the
// projects' keys, and `repos` the repositories they list.
// Code is never touched, so JSON in a block keeps its "@name".
export function remarkCrew(
	options: {
		projects?: ReadonlyArray<string>
		repos?: ReadonlyArray<string>
	} = {}
) {
	const keys = new Set(options.projects)
	const repos = new Set(options.repos?.map((repo) => repo.toLowerCase()))
	return (tree: Root) => {
		visit(tree, 'code', (node, index, parent) => {
			if (!parent || index === undefined) return
			const lang = node.lang
			if (!lang || (lang !== 'mermaid' && !isBlockKind(lang))) return
			parent.children[index] = {
				type: 'crewBlock',
				data: {
					hName: 'figure',
					hProperties: { dataBlock: lang, dataSource: node.value },
				},
			}
		})
		visit(tree, 'paragraph', (node) => {
			const content = node.children.filter(
				(child) => child.type !== 'text' || child.value.trim()
			)
			const only = content[0]
			if (content.length !== 1 || only.type !== 'link') return
			if (!/^doc:/i.test(only.url)) return
			// mdast-util-to-hast reads `hProperties`; its types are not a
			// dependency here.
			const data = (only.data ??= {}) as {
				hProperties?: Record<string, unknown>
			}
			data.hProperties = { ...data.hProperties, dataChip: 'block' }
		})
		splitText(tree, mention, (name) => ({
			type: 'strong',
			children: [{ type: 'text', value: name }],
		}))
		splitText(tree, itemReference, (ref) => ({
			type: 'link',
			url: itemHref(parseItemRef(ref)!),
			children: [{ type: 'text', value: ref }],
		}))
		splitText(tree, issueRef, (ref) => {
			const at = ref.lastIndexOf('#')
			const on = ref.slice(0, at)
			if (
				on &&
				(on.includes('/') ? !repos.has(on.toLowerCase()) : !keys.has(on))
			) {
				return { type: 'text', value: ref }
			}
			return {
				type: 'link',
				url: githubHref(Number(ref.slice(at + 1)), on || undefined),
				children: [{ type: 'text', value: ref }],
			}
		})
	}
}

// Replaces each match of `pattern` (two groups: the character before, then
// the token) in prose with `build(token)`. A link's own text is left alone,
// so it keeps its target and its look.
function splitText(
	tree: Root,
	pattern: RegExp,
	build: (token: string) => PhrasingContent
) {
	visit(tree, (node, index, parent) => {
		if (node.type === 'link' || node.type === 'linkReference') return SKIP
		if (node.type !== 'text' || !parent || index === undefined) return
		const parts = node.value.split(pattern)
		if (parts.length === 1) return
		// split() with two groups yields [text, before, token, text, ...].
		const nodes: Array<PhrasingContent> = []
		for (let i = 0; i < parts.length; i += 3) {
			const text = parts[i] + (parts[i + 1] ?? '')
			if (text) nodes.push({ type: 'text', value: text })
			const token = parts[i + 2]
			if (token) nodes.push(build(token))
		}
		;(parent.children as Array<PhrasingContent>).splice(index, 1, ...nodes)
		return [SKIP, index + nodes.length]
	})
}
