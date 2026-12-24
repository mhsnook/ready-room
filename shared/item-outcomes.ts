import { z } from 'zod'

// What becomes of an item a closed pull request left unchecked: ItemState in
// spec/threads/items.spock (docs/threads.md). Apart from shared/rituals.ts,
// which reads shared/crew.ts, so that the wrap-up card there can use it.

// In the order the app offers them.
export const itemOutcomes = [
	'not-an-issue',
	'fixed-elsewhere',
	'filed',
	'parked',
] as const
export const ItemOutcomeSchema = z.enum(itemOutcomes)
export type ItemOutcomeType = z.infer<typeof ItemOutcomeSchema>

// `waiting` is in its open thread, for the admin to settle; `parked` is on
// the global list.
export const itemStates = ['waiting', ...itemOutcomes] as const
export const ItemStateSchema = z.enum(itemStates)
export type ItemStateType = z.infer<typeof ItemStateSchema>

export const itemStateLabels: Record<ItemStateType, string> = {
	waiting: 'To decide',
	'not-an-issue': 'Not an issue',
	'fixed-elsewhere': 'Fixed elsewhere',
	filed: 'Filed',
	parked: 'Parked',
}

// Before the reference: "Filed as sunlo#812", "Fixed elsewhere in sunlo#40".
export const issueWord = (state: ItemStateType) =>
	state === 'filed' ? 'as' : 'in'

export const outcomeText = (item: {
	state: ItemStateType
	issue: string | null
}) =>
	`${itemStateLabels[item.state]}${item.issue ? ` ${issueWord(item.state)} ${item.issue}` : ''}`

// An item's text is anyone's text on a public repository, kept as one line.
export const ITEM_TEXT_MAX = 300
export const ItemTextSchema = z.string().trim().min(1).max(ITEM_TEXT_MAX)

// An issue or a pull request, as the crew writes one: "sunlo#812" or
// "owner/name#812". "p#41" is an item (itemRef).
export const IssueRefSchema = z
	.string()
	.trim()
	.regex(
		/^(?!p#)[\w.-]+(\/[\w.-]+)?#\d+$/i,
		'An issue is project#123 or owner/name#123'
	)

// How the crew writes an item, "p#41", which opens it in the app. A bare
// "#41" is an issue on GitHub.
export const itemRef = (id: number) => `p#${id}`
export const parseItemRef = (text: string) => {
	const id = /^p#(\d+)$/i.exec(text.trim())?.[1]
	return id ? Number(id) : null
}

// One outcome as the admin chooses it. `issue` is where a filed item went, or
// where one was fixed elsewhere, if they say. `text` rewords a parked one.
export const OutcomeChoiceSchema = z
	.object({
		outcome: ItemOutcomeSchema,
		issue: IssueRefSchema.nullish(),
		text: ItemTextSchema.nullish(),
	})
	.refine((choice) => choice.outcome !== 'filed' || !!choice.issue, {
		message: 'Filed needs the issue',
		path: ['issue'],
	})
export type OutcomeChoiceType = z.infer<typeof OutcomeChoiceSchema>

export const takesIssue = (outcome: ItemOutcomeType | null) =>
	outcome === 'filed' || outcome === 'fixed-elsewhere'

// A choice with only what its outcome takes: an issue, or a rewording.
export const trimmedChoice = <T extends ItemOutcomeType | null>(choice: {
	outcome: T
	issue?: string | null
	text?: string | null
}) => ({
	outcome: choice.outcome,
	issue: (takesIssue(choice.outcome) && choice.issue) || null,
	text: (choice.outcome === 'parked' && choice.text) || null,
})
