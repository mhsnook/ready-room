import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
	stageNames,
	type ChecklistItemType,
	type ThreadStageType,
} from '../../../shared/crew'

const chip = 'text-meta inline-flex shrink-0 items-center gap-1 rounded px-1.5'

const looks: Record<ThreadStageType, string> = {
	opened: 'text-muted-foreground border',
	'under-way': 'border-primary-700 text-primary-700 border',
	'ready-to-wrap': 'bg-primary-100 text-primary-800 font-medium',
	closed: 'bg-muted text-muted-foreground',
}

// Where a thread is in its life: `stage` in spec/threads/lifecycle.spock.
// The address bar counts the finished-when items in words; a row draws a
// segment for each.
export function StageChip({
	stage,
	finishedWhen,
	toDecide = 0,
	segments = false,
}: {
	stage: ThreadStageType
	finishedWhen: ReadonlyArray<ChecklistItemType>
	// The items its pull request left that wait for an outcome.
	toDecide?: number
	segments?: boolean
}) {
	const listed =
		finishedWhen.length > 0 &&
		(stage === 'under-way' || (segments && stage === 'ready-to-wrap'))
	const done = finishedWhen.filter((item) => item.done).length
	return (
		<span
			data-testid="thread-stage"
			data-state={stage}
			className="inline-flex min-w-0 shrink-0 items-center gap-1.5"
		>
			<span className={cn(chip, looks[stage])}>
				{stage === 'closed' && <Check className="size-3" />}
				{stageNames[stage]}
				{listed && !segments && (
					<span className="font-normal @max-md:hidden">
						· {done} of {finishedWhen.length} finished
					</span>
				)}
			</span>
			{listed && segments && (
				<span
					className="flex items-center gap-0.5"
					title={`${done} of ${finishedWhen.length} finished`}
				>
					{finishedWhen.map((item, index) => (
						<span
							// A segment holds no state, and two items may share a text.
							// oxlint-disable-next-line react/no-array-index-key
							key={index}
							className={cn(
								'h-1.5 w-2.5 rounded-sm',
								item.done ? 'bg-primary-700' : 'bg-neutral-200'
							)}
						/>
					))}
				</span>
			)}
			{toDecide > 0 && (
				<span
					className="text-warning-800 text-meta font-medium"
					data-testid="thread-to-decide"
				>
					{toDecide} to decide
				</span>
			)}
		</span>
	)
}
