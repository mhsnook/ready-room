import { pickedLine } from './flows'
import {
	stepLabel,
	type CrewKey,
	type PaintingType,
	type SketchType,
} from '../../shared/crew'

// The labels of a card's options, in order: A, B, C.
export const optionLabel = (index: number) => String.fromCharCode(65 + index)

// The agent hears `said` and then `next`.
function cardPickReports(input: {
	agent: CrewKey
	said: string
	next: string
}): Array<{ agent: CrewKey; body: string }> {
	return [{ agent: input.agent, body: `${input.said}. ${input.next}` }]
}

// The admin went with one of an agent's sketches. On a card of new versions
// for a flow's step, the pick becomes that step's picture.
export function sketchPickReports(input: {
	agent: CrewKey
	title: string
	sketch: SketchType
	by: string
	step?: { index: number; flowTitle: string; kept: boolean }
}): Array<{ agent: CrewKey; body: string }> {
	const { agent, title, sketch, by, step } = input
	return cardPickReports({
		agent,
		said: step
			? `${by} went with version ${sketch.label} for step ${stepLabel(step.index)} of the flow "${step.flowTitle}": ${sketch.idea}`
			: `${by} went with sketch ${sketch.label} of "${title}": ${sketch.idea}`,
		next: step
			? pickedLine(step.index, sketch.id, step.kept)
			: `Its HTML is sketch ${sketch.id}.`,
	})
}

// A pick can approve a flow's last step, and the favour that waited on the
// flow hears `approval` with the pick, or apart from it when the versions were
// posted in another conversation.
export const withApproval = <T extends { run: string; body: string }>(
	picks: Array<T>,
	approval: T | null
): Array<T> => {
	if (!approval) return picks
	return picks.some((pick) => pick.run === approval.run)
		? picks.map((pick) => ({
				...pick,
				body: `${pick.body}\n\n${approval.body}`,
			}))
		: [...picks, approval]
}

// The admin went with one of the painter's paintings. The agent hears where
// to look at it and is asked to keep what the pick says about the admin's
// taste.
export function paintingPickReports(input: {
	agent: CrewKey
	title: string
	painting: PaintingType
	by: string
}): Array<{ agent: CrewKey; body: string }> {
	const { agent, title, painting, by } = input
	const where = painting.svg
		? `It is SVG ${painting.svg.id}${painting.svg.png === null ? '' : `; look at its rendering, image ${painting.svg.png}`}.`
		: `It is image ${painting.image?.id}.`
	return cardPickReports({
		agent,
		said: `${by} went with painting ${painting.label} of "${title}", in the ${painting.style} style`,
		next: `${where} Look at it with look_at_image to see what they liked, keep that in your Design document or your memory, and carry it into your sketches within the brand.`,
	})
}
