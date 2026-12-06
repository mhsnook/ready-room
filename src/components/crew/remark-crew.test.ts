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
