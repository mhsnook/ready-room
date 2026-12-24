import { Input } from '@/components/ui/input'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
	ITEM_TEXT_MAX,
	itemOutcomes,
	itemRef,
	itemStateLabels,
	OutcomeChoiceSchema,
	type ItemOutcomeType,
	type OutcomeChoiceType,
} from '../../../shared/item-outcomes'
import type { ParkedItemType } from '../../../shared/rituals'

// An outcome as the admin fills it in.
export type OutcomeDraft = {
	outcome: ItemOutcomeType | null
	issue: string
	text: string
}

// The proposal, for the admin to accept or change. One that is a draft for
// GitHub is accepted by filing the draft instead.
export const proposedDraft = (
	item: Pick<ParkedItemType, 'text' | 'proposal'>
): OutcomeDraft => {
	const proposal = item.proposal?.draft ? null : item.proposal
	return {
		outcome: proposal?.outcome ?? null,
		issue: proposal?.issue ?? '',
		text: proposal?.text ?? item.text,
	}
}

// What the draft sends, or null while it is not a whole outcome.
export function choiceOf(draft: OutcomeDraft): OutcomeChoiceType | null {
	const { outcome, issue, text } = draft
	return (
		OutcomeChoiceSchema.safeParse({
			outcome,
			issue:
				outcome === 'filed' || outcome === 'fixed-elsewhere'
					? issue.trim() || null
					: null,
			text: outcome === 'parked' ? text.trim() || null : null,
		}).data ?? null
	)
}

const options = itemOutcomes.map((outcome) => ({
	value: outcome,
	label: outcome === 'parked' ? 'Park it' : itemStateLabels[outcome],
}))

// The outcome picker, with the one field its outcome takes: a reference for
// a filed item or one fixed elsewhere, the wording for a parked one.
export function OutcomeFields({
	id,
	draft,
	onChange,
}: {
	id: number
	draft: OutcomeDraft
	onChange: (draft: OutcomeDraft) => void
}) {
	const { outcome } = draft
	return (
		<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
			<Select
				value={outcome}
				items={options}
				onValueChange={(value) =>
					onChange({ ...draft, outcome: value as ItemOutcomeType })
				}
			>
				<SelectTrigger
					className="text-meta h-8 w-auto min-w-36 gap-1"
					aria-label={`Outcome of ${itemRef(id)}`}
					data-testid="item-outcome"
				>
					<SelectValue placeholder="Choose an outcome" />
				</SelectTrigger>
				<SelectContent>
					{options.map((option) => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{(outcome === 'filed' || outcome === 'fixed-elsewhere') && (
				<Input
					value={draft.issue}
					onChange={(event) =>
						onChange({ ...draft, issue: event.target.value })
					}
					placeholder={
						outcome === 'filed' ? 'project#123' : 'project#123, if any'
					}
					aria-label={`Issue or pull request for ${itemRef(id)}`}
					className="h-8 w-40 text-sm"
					data-testid="item-outcome-issue"
				/>
			)}
			{outcome === 'parked' && (
				<Textarea
					value={draft.text}
					onChange={(event) => onChange({ ...draft, text: event.target.value })}
					maxLength={ITEM_TEXT_MAX}
					rows={2}
					aria-label={`Wording of ${itemRef(id)}`}
					className="min-h-0 basis-full text-sm"
					data-testid="item-outcome-text"
				/>
			)}
		</div>
	)
}
