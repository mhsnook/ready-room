import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import type { CrewKey } from '../../../shared/crew'
import {
	listTypes,
	type ListKey,
	type OutcomeOf,
} from '../../../shared/thread-lists'

// The outcome of an item in a thread's list: a picker of its type's outcomes
// while the admin can settle it, and its name after.
export function ListOutcome<K extends ListKey>({
	list,
	text,
	to,
	members,
	settled,
	onChoose,
}: {
	list: K
	text: string
	to: OutcomeOf<K>
	members: ReadonlyArray<CrewKey>
	settled: boolean
	onChoose: (to: OutcomeOf<K>) => void
}) {
	const { choices, name, outcomeOf } = listTypes[list]
	const mark = {
		'data-testid': 'list-outcome',
		'data-state': settled ? 'settled' : 'waiting',
		'data-key': outcomeOf(to),
	}
	if (settled) {
		return (
			<span className="text-muted-foreground text-meta" {...mark}>
				{name(to)}
			</span>
		)
	}
	const options = choices(members).map((choice) => ({
		value: name(choice),
		label: name(choice),
		to: choice,
	}))
	return (
		<Select
			value={name(to)}
			items={options}
			onValueChange={(value) => {
				const chosen = options.find((option) => option.value === value)
				if (chosen) onChoose(chosen.to)
			}}
		>
			<SelectTrigger
				className="text-meta h-8 w-auto gap-1"
				aria-label={`Where "${text}" goes`}
				{...mark}
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
