import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { threadStages, type ThreadStageType } from '../../../shared/crew'
import { StageChip } from './stage-chip'

// The spec's Stage, by the name the chip gives each in `data-state`. A
// thread the app lists has started, so NotStarted has no chip.
const SPEC_NAMES: Record<string, ThreadStageType | null> = {
	NotStarted: null,
	Opened: 'opened',
	UnderWay: 'under-way',
	ReadyToWrap: 'ready-to-wrap',
	Closed: 'closed',
}

const specStages = () =>
	/type Stage =([^}]+?)\n\n/
		.exec(readFileSync('spec/threads/lifecycle.spock', 'utf8'))![1]
		.split('|')
		.map((variant) => variant.trim())
		.filter(Boolean)

const finishedWhen = [
	{ text: 'Designs approved', done: true },
	{ text: 'Shipped', done: false },
]

const text: Record<ThreadStageType, string> = {
	opened: 'Opened',
	'under-way': 'Under way· 1 of 2 finished',
	'ready-to-wrap': 'Ready to wrap',
	closed: 'Closed',
}

const render = (stage: ThreadStageType, segments = false) =>
	renderToStaticMarkup(
		<StageChip stage={stage} finishedWhen={finishedWhen} segments={segments} />
	)

const counted = (toDecide: number) =>
	renderToStaticMarkup(
		<StageChip stage="opened" finishedWhen={[]} toDecide={toDecide} />
	)

const segmentCount = (html: string) =>
	(html.match(/h-1\.5 w-2\.5/g) ?? []).length

describe('the stage chip', () => {
	it("shows every stage of the spec's stage, and no other", () => {
		expect(
			specStages()
				.map((variant) => SPEC_NAMES[variant])
				.filter((stage) => stage !== null)
				.toSorted()
		).toEqual([...threadStages].toSorted())
	})

	it.each(threadStages)('renders %s', (stage) => {
		const html = render(stage)
		expect(html).toContain(`data-state="${stage}"`)
		expect(html.replace(/<[^>]+>/g, '')).toBe(text[stage])
	})

	it('counts the items to decide, while there are any', () => {
		expect(counted(3)).toContain('3 to decide')
		expect(counted(0)).not.toContain('to decide')
	})

	it('draws a segment for each finished-when item on a row, while the thread is under way or ready to wrap', () => {
		expect(segmentCount(render('opened', true))).toBe(0)
		expect(segmentCount(render('under-way', true))).toBe(2)
		expect(segmentCount(render('ready-to-wrap', true))).toBe(2)
		expect(segmentCount(render('closed', true))).toBe(0)
		expect(render('under-way', true)).not.toContain('finished</span>')
	})
})
