import { describe, expect, it } from 'vitest'
import { fromMarkdown } from 'mdast-util-from-markdown'
import type { Link } from 'mdast'
import { visit } from 'unist-util-visit'
import { remarkCrew } from './remark-crew'

// Each link in `markdown`, by its text, and whether it was marked a block.
const chips = (markdown: string) => {
	const tree = fromMarkdown(markdown)
	remarkCrew()(tree)
	const found: Record<string, boolean> = {}
	visit(tree, 'link', (node: Link) => {
		const text = node.children.map((child) =>
			child.type === 'text' ? child.value : ''
		)
		const data = node.data as { hProperties?: { dataChip?: string } }
		found[text.join('')] = data?.hProperties?.dataChip === 'block'
	})
	return found
}

describe('a doc: link on a line of its own', () => {
	it('is a block alone in its paragraph', () => {
		expect(chips('Here it is:\n\n[the Roadmap](doc:3)\n')).toEqual({
			'the Roadmap': true,
		})
	})

	it('is a block alone in a list item', () => {
		expect(chips('- [the Roadmap](doc:3)\n- [](doc:4)\n')).toEqual({
			'the Roadmap': true,
			'': true,
		})
	})

	it('stays inline in a sentence', () => {
		expect(chips('See [the Roadmap](doc:3) for the plan.\n')).toEqual({
			'the Roadmap': false,
		})
		expect(chips('- Read [the Roadmap](doc:3) first\n')).toEqual({
			'the Roadmap': false,
		})
	})

	it('leaves other links alone', () => {
		expect(chips('[a site](https://example.com)\n')).toEqual({
			'a site': false,
		})
	})
})

// Each link's target, by its text.
const targets = (markdown: string) => {
	const tree = fromMarkdown(markdown)
	remarkCrew({ projects: ['tide'], repos: ['example/tide'] })(tree)
	const found: Array<[string, string]> = []
	visit(tree, 'link', (node: Link) => {
		const [child] = node.children
		found.push([child.type === 'text' ? child.value : '', node.url])
	})
	return found
}

describe('references in prose', () => {
	it('links an item apart from an issue', () => {
		expect(
			targets('p#41 is in tide#40; see #41, (p#42) and example/tide#3.')
		).toEqual([
			['p#41', 'item:41'],
			['tide#40', 'github:tide#40'],
			['#41', 'github:41'],
			['p#42', 'item:42'],
			['example/tide#3', 'github:example/tide#3'],
		])
	})

	it('leaves code and longer words alone', () => {
		expect(targets('`p#41`, app#41 and p#41x')).toEqual([])
	})
})
