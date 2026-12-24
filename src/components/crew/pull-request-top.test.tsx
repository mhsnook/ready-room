import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PullRequestTop } from './pull-request-top'

const event = {
	kind: 'pr' as const,
	number: 33,
	title: 'Ask <b>once</b>',
	url: 'https://github.com/example/tide/pull/33',
}

describe("the top of a pull request's thread", () => {
	it.each(['merged', 'closed'] as const)(
		'renders a pull request that %s, with its title, summary and link',
		(action) => {
			const html = renderToStaticMarkup(
				<PullRequestTop
					event={{ ...event, action }}
					summary="Asks for the name once."
				/>
			)
			expect(html).toContain(`data-state="${action}"`)
			expect(html).toContain('Ask &lt;b&gt;once&lt;/b&gt;')
			expect(html).toContain('Asks for the name once.')
			expect(html).toContain('href="https://github.com/example/tide/pull/33"')
		}
	)

	it('has no summary until an agent writes the context, and no link off GitHub', () => {
		const html = renderToStaticMarkup(
			<PullRequestTop
				event={{ ...event, action: 'merged', url: 'javascript:x' }}
				summary={null}
			/>
		)
		expect(html).not.toContain('thread-pull-request-summary')
		expect(html).not.toContain('javascript')
		expect(html).not.toMatch(/<(a|svg)/)
		expect(html).toContain('Pull request #33, merged')
	})
})
