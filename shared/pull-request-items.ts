import { z } from 'zod'

// What a closed pull request left unchecked, as an item of its thread's list
// (docs/threads.md, "A pull request's items"). Apart from shared/rituals.ts,
// which reads shared/crew.ts, so that the cards and threads there can use it.

// An item's text is anyone's text on a public repository, kept as one line.
export const ITEM_TEXT_MAX = 300
export const PROPOSAL_WHY_MAX = 300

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

export const ItemOutcomeSchema = z.discriminatedUnion('as', [
	z.object({ as: z.literal('not-an-issue') }),
	z.object({
		as: z.literal('fixed-elsewhere'),
		ref: IssueRefSchema.optional(),
	}),
	z.object({ as: z.literal('filed'), ref: IssueRefSchema }),
	// `text` rewords it.
	z.object({
		as: z.literal('parked'),
		text: z
			.string()
			.trim()
			.min(1, 'A parked item needs some wording')
			.max(ITEM_TEXT_MAX)
			.optional(),
	}),
])
export type ItemOutcomeType = z.infer<typeof ItemOutcomeSchema>

export const itemOutcomeNames: Record<ItemOutcomeType['as'], string> = {
	'not-an-issue': 'Not an issue',
	'fixed-elsewhere': 'Fixed elsewhere',
	filed: 'Filed',
	parked: 'Parked',
}

// ---- The parked list, where a parked item goes ---------------------------

export const parkedStates = ['waiting', 'done', 'dropped', 'filed'] as const
export const ParkedStateSchema = z.enum(parkedStates)
export type ParkedStateType = z.infer<typeof ParkedStateSchema>

export const parkedStateLabels: Record<ParkedStateType, string> = {
	waiting: 'Waiting',
	done: 'Done',
	dropped: 'Dropped',
	filed: 'Filed',
}

// Where an item stands on the parked list. `issue` is set when it is filed.
export const ListedSchema = z.object({
	state: ParkedStateSchema,
	issue: z.string().nullable(),
})
export type ListedType = z.infer<typeof ListedSchema>

// `POST /api/crew/threads/:root/settle`, and one of the wrap-up card's.
export const SettleInputSchema = z.object({
	id: z.number().int(),
	to: ItemOutcomeSchema,
})
export type SettleInputType = z.infer<typeof SettleInputSchema>
