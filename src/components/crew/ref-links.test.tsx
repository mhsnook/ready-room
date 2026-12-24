import { describe, expect, it } from 'vitest'
import { threadsQuery } from '@/lib/crew'
import { parkedQuery } from '@/lib/rituals'
import type { PullRequestItemType } from '../../../shared/crew'
import type { ParkedItemType } from '../../../shared/rituals'
import { DraftCovers } from './github-card'
import { ItemLink } from './ref-links'
import { renderOnPage, textOf } from './router.fixture'

const link = (
	item: Partial<PullRequestItemType> | null,
	closedAt: string | null = null,
	parked: Array<Partial<ParkedItemType>> = []
) =>
	renderOnPage(<ItemLink id={41}>p#41</ItemLink>, [
		[
			threadsQuery().queryKey,
			{
				threads: [
					{
						root: { id: 'root' },
						place: 'project:tide',
						project: 'tide',
						closedAt,
						pullRequest: item
							? [{ id: 41, to: null, listed: null, ...item }]
							: [],
					},
				],
			},
		],
		[parkedQuery().queryKey, parked],
	])

const IN_THREAD = 'href="/project/tide?thread=root&amp;item=41"'
const ON_LIST =
	'href="/settings/memories?kind=parked&amp;owner=tide&amp;item=41"'
const parked = {
	to: { as: 'parked' },
	listed: { state: 'waiting', issue: null },
} as const

describe('p#41', () => {
	it.each([
		['undecided', {}, null, IN_THREAD],
		['settled', { to: { as: 'not-an-issue' } }, null, IN_THREAD],
		['parked', parked, null, IN_THREAD],
		['parked', parked, '2026-12-01T10:00:00.000Z', ON_LIST],
	] as const)('is %s', async (state, item, closedAt, href) => {
		const html = await link(item, closedAt)
		expect(html).toContain(`data-state="${state}"`)
		expect(html).toContain(href)
	})

	it('opens the parked list for one whose thread is not listed, and is plain text for one nowhere', async () => {
		const listed = await link(null, null, [
			{ id: 41, project: 'tide', state: 'done' },
		])
		expect(listed).toContain('data-state="parked"')
		expect(listed).toContain(ON_LIST)
		const gone = await link(null)
		expect(textOf(gone)).toContain('p#41')
		expect(gone).not.toContain('crew-item-link')
	})
})

describe("a GitHub draft's items", () => {
	it.each([
		['waiting', true, 'Filing this settles p#41, p#42'],
		['answered', false, 'Covers p#41, p#42'],
	] as const)('are %s', async (state, waiting, words) => {
		const html = await renderOnPage(
			<DraftCovers ids={[41, 42]} waiting={waiting} />
		)
		expect(html).toContain(`data-state="${state}"`)
		expect(textOf(html)).toContain(words)
		expect(html).toMatch(/<div[^>]*github-draft-covers/)
	})
})
