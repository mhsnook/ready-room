import { describe, expect, it } from 'vitest'
import {
	optionLabel,
	paintingPickReports,
	sketchPickReports,
	withApproval,
} from './picks'

describe('optionLabel', () => {
	it('labels options A, B, C in order', () => {
		expect([0, 1, 2, 3].map(optionLabel)).toEqual(['A', 'B', 'C', 'D'])
	})
})

describe('paintingPickReports', () => {
	const painting = {
		id: 3,
		label: 'B',
		style: 'Risograph',
		model: 'black-forest-labs/flux-3-image-klein' as const,
		image: { id: 41, width: 1024, height: 1280 },
		svg: null,
		error: null,
	}

	it('tells the agent where to look', () => {
		const [painted] = paintingPickReports({
			agent: 'product-2',
			title: 'The review screen',
			painting,
			by: 'sam',
		})
		const said =
			'sam went with painting B of "The review screen", in the Risograph style'
		expect(painted.agent).toBe('product-2')
		expect(painted.body).toContain(`${said}. It is image 41.`)
		expect(painted.body).toContain('look_at_image')
		expect(painted.body).toContain('Design document')
	})

	it('points at an SVG’s rendering', () => {
		const [painted] = paintingPickReports({
			agent: 'product-2',
			title: 'An icon',
			painting: {
				...painting,
				image: null,
				svg: { id: 5, title: 't', width: 24, height: 24, png: 42 },
			},
			by: 'sam',
		})
		expect(painted.body).toContain(
			'It is SVG 5; look at its rendering, image 42.'
		)
	})
})

describe('sketchPickReports', () => {
	const sketch = {
		id: 7,
		label: 'B',
		idea: 'One card at a time, full screen',
		frame: 'phone' as const,
	}

	it('tells the agent who drew it', () => {
		const [drew] = sketchPickReports({
			agent: 'product-2',
			title: 'The review screen',
			sketch,
			by: 'sam',
		})
		const said =
			'sam went with sketch B of "The review screen": One card at a time, full screen'
		expect(drew).toEqual({
			agent: 'product-2',
			body: `${said}. Its HTML is sketch 7.`,
		})
	})

	it('names the flow step a picked version replaces', () => {
		const [drew] = sketchPickReports({
			agent: 'product-2',
			title: 'Step 3, calmer',
			sketch,
			by: 'sam',
			step: { index: 2, flowTitle: 'First review', kept: false },
		})
		const said =
			'sam went with version B for step 3 of the flow "First review": One card at a time, full screen'
		expect(drew.body).toBe(
			`${said}. Step 3 is now sketch 7; use that id in the flow's document.`
		)
	})

	it('says the step keeps its picture when that was the one picked', () => {
		const [drew] = sketchPickReports({
			agent: 'product-2',
			title: 'Step 3, calmer',
			sketch,
			by: 'sam',
			step: { index: 2, flowTitle: 'First review', kept: true },
		})
		expect(drew.body).toContain(
			"That was the step's current picture, so step 3 keeps sketch 7."
		)
	})

	it('tells a principal who drew it only once', () => {
		expect(
			sketchPickReports({
				agent: 'product-1',
				title: 'The review screen',
				sketch,
				by: 'sam',
			})
		).toHaveLength(1)
	})
})

describe('withApproval', () => {
	const pick = { agent: 'product-2', body: 'Went with B.', run: 'favour:f' }
	const approval = { ...pick, body: 'Approved every step.' }

	it('tells the conversation of the pick in one report', () => {
		expect(withApproval([pick], approval)).toEqual([
			{ ...pick, body: 'Went with B.\n\nApproved every step.' },
		])
	})

	it('tells the conversation of the flow apart when it is another', () => {
		const elsewhere = { ...pick, run: 'memory' }
		expect(withApproval([elsewhere], approval)).toEqual([elsewhere, approval])
	})

	it('adds nothing when the flow held no favour', () => {
		expect(withApproval([pick], null)).toEqual([pick])
	})
})
