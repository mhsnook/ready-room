import { cn } from '@/lib/utils'
import {
	itemStateLabels,
	type ItemStateType,
} from '../../../shared/item-outcomes'
import { githubHref, parseRef } from '@/lib/refs'
import { RefLink } from './ref-links'

const looks: Record<ItemStateType, string> = {
	waiting: 'bg-warning-100 text-warning-900 font-medium',
	'not-an-issue': 'text-muted-foreground border',
	'fixed-elsewhere': 'bg-muted text-foreground',
	filed: 'bg-primary-100 text-primary-800',
	parked: 'border-primary-700 text-primary-700 border',
}

// Where an item a closed pull request left stands: ItemState in
// spec/threads/items.spock.
export function ItemStateChip({
	state,
	issue,
}: {
	state: ItemStateType
	issue: string | null
}) {
	return (
		<span
			data-testid="item-state"
			data-state={state}
			className={cn(
				'text-meta inline-flex items-center gap-1 rounded px-1.5',
				looks[state]
			)}
		>
			{itemStateLabels[state]}
			{issue && (
				<span className="font-normal">
					{state === 'filed' ? 'as' : 'in'} <IssueLink issue={issue} />
				</span>
			)}
		</span>
	)
}

// "sunlo#812" or "owner/name#812", linked as in a message.
export function IssueLink({ issue }: { issue: string }) {
	const [on, number] = issue.split('#')
	const target = parseRef(githubHref(Number(number), on))
	return target ? <RefLink target={target}>{issue}</RefLink> : issue
}
