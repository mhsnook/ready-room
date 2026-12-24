import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
	ITEM_TEXT_MAX,
	ItemOutcomeSchema,
	itemOutcomeNames,
	itemRef,
	type ItemOutcomeType,
} from '../../../shared/pull-request-items'
import { outcomesOf } from '../../../shared/thread-lists'
import { DestinationPicker } from './destination-picker'

export type OutcomeDraft = {
	as: ItemOutcomeType['as'] | null
	ref: string
	text: string
}

export const draftOf = (
	text: string,
	to: ItemOutcomeType | null
): OutcomeDraft => ({
	as: to?.as ?? null,
	ref: (to && 'ref' in to && to.ref) || '',
	text: (to && 'text' in to && to.text) || text,
})

const parse = ({ as, ref, text }: OutcomeDraft) =>
	ItemOutcomeSchema.safeParse({
		as,
		// Only a filed item has to have one.
		ref: ref.trim() || (as === 'filed' ? '' : undefined),
		text,
	})

// What the draft sends, or null while it is not a whole outcome.
export const outcomeOf = (draft: OutcomeDraft) => parse(draft).data ?? null

// Why it is not one, once an outcome is chosen.
export const problemWith = (draft: OutcomeDraft) =>
	draft.as && (parse(draft).error?.issues[0].message ?? null)

export function ItemLine({ id, text }: { id: number; text: string }) {
	return (
		<p>
			<span className="text-muted-foreground text-meta me-1.5">
				{itemRef(id)}
			</span>
			{text}
		</p>
	)
}

export function OutcomePicker({
	id,
	draft,
	onChange,
}: {
	id: number
	draft: OutcomeDraft
	onChange: (draft: OutcomeDraft) => void
}) {
	const problem = problemWith(draft)
	const problemId = useId()
	const invalid = {
		'aria-invalid': !!problem,
		'aria-describedby': problem ? problemId : undefined,
	}
	return (
		<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
			<DestinationPicker
				label={`Outcome of ${itemRef(id)}`}
				placeholder="Choose an outcome"
				value={draft.as}
				options={outcomesOf('pullRequest')}
				keyOf={(as) => as}
				nameOf={(as) => itemOutcomeNames[as]}
				onChoose={(as) => onChange({ ...draft, as })}
			/>
			{(draft.as === 'filed' || draft.as === 'fixed-elsewhere') && (
				<Input
					value={draft.ref}
					onChange={(event) => onChange({ ...draft, ref: event.target.value })}
					placeholder={
						draft.as === 'filed' ? 'project#123' : 'project#123, if any'
					}
					aria-label={`Issue or pull request for ${itemRef(id)}`}
					className="h-8 w-40 text-sm"
					{...invalid}
				/>
			)}
			{draft.as === 'parked' && (
				<Textarea
					value={draft.text}
					onChange={(event) => onChange({ ...draft, text: event.target.value })}
					maxLength={ITEM_TEXT_MAX}
					rows={2}
					aria-label={`Wording of ${itemRef(id)}`}
					className="min-h-0 basis-full text-sm"
					{...invalid}
				/>
			)}
			{problem && (
				<p
					id={problemId}
					className="text-destructive basis-full text-xs"
					data-testid="item-outcome-problem"
				>
					{problem}
				</p>
			)}
		</div>
	)
}
