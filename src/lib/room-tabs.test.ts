import { describe, expect, it } from 'vitest'
import type { CrewMessageType, ThreadType } from '../../shared/crew'
import { threadsIn } from './open-threads'
import { placeLink, tabRows, validateItemSearch } from './room-tabs'

const ME = 'admin:dev'

const message = (id: string, at: string, author = ME): CrewMessageType => ({
	id,
	at,
	author,
	authorName: author,
	body: id,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'room:product-1',
	corrected: null,
	receipt: false,
	parent: null,
	github: null,
	wokenBy: null,
	pick: null,
})

const thread = (
	root: CrewMessageType,
	extra: Partial<ThreadType> = {}
): ThreadType => ({
	root,
	place: 'room:product-1',
	agent: 'product-1',
	members: ['product-1'],
	kind: 'compose',
	project: null,
	source: null,
	startedBy: ME,
	at: root.at,
	closedAt: null,
	seenAt: null,
	title: null,
	brief: {
		context: null,
		goal: null,
		finishedWhen: [],
		adminTodos: [],
		learnings: [],
		outcome: null,
	},
	pullRequest: [],
	...extra,
})

describe('tabRows', () => {
	// An older message made into a thread after `later` started.
	const older = message('older', '2026-12-01T09:00:00.000Z')
	const later = message('later', '2026-12-02T09:00:00.000Z')
	const closed = message('closed', '2026-12-02T10:00:00.000Z')
	const rows = threadsIn(
		'room:product-1',
		{
			threads: [
				thread(older, { at: '2026-12-03T09:00:00.000Z' }),
				thread(later),
				thread(closed, { closedAt: '2026-12-02T11:00:00.000Z' }),
			],
			favours: [],
			replies: {
				later: [message('reply', '2026-12-04T09:00:00.000Z', 'product-1')],
			},
		},
		ME,
		{}
	)
	const keys = (hidden: Record<string, string>, selected: string | null) =>
		tabRows(rows, hidden, selected).map((row) => row.root.id)

	it('shows open threads in the order they started', () => {
		expect(keys({}, null)).toEqual(['later', 'older'])
	})

	it('leaves off a tab taken off the strip until someone writes there', () => {
		expect(keys({ older: '2026-12-05T09:00:00.000Z' }, null)).toEqual(['later'])
		expect(keys({ later: '2026-12-03T09:00:00.000Z' }, null)).toEqual([
			'later',
			'older',
		])
	})

	it('always shows the selected thread, closed or taken off', () => {
		expect(keys({ older: '2026-12-05T09:00:00.000Z' }, 'older')).toEqual([
			'later',
			'older',
		])
		expect(keys({}, 'closed')).toEqual(['later', 'closed', 'older'])
	})
})

describe('placeLink', () => {
	it('links each kind of room to its route', () => {
		expect(placeLink('room:product-1')).toEqual({
			to: '/room/$room',
			params: { room: 'product-1' },
		})
		expect(placeLink('project:sunlo')).toEqual({
			to: '/project/$key',
			params: { key: 'sunlo' },
		})
		expect(placeLink('ready')).toEqual({ to: '/' })
	})
})

describe('validateItemSearch', () => {
	it('keeps an id, as a number or as text, and nothing else', () => {
		expect(validateItemSearch({ item: 41 })).toEqual({ item: 41 })
		expect(validateItemSearch({ item: '41' })).toEqual({ item: 41 })
		for (const item of [undefined, null, '', 'p#41', 0, -1, 1.5, true, [41]]) {
			expect(validateItemSearch({ item })).toEqual({})
		}
	})
})
