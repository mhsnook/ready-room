import { crewNames, type WaitingOnType } from '../../../shared/crew'

// Whose move it is in a thread: `waiting_on` in spec/threads/lifecycle.spock.
// Apart from "N new", which is about what the admin has read.
export function WaitingChip({
	waiting,
	testId = 'thread-waiting',
}: {
	waiting: WaitingOnType
	testId?: string
}) {
	const props = {
		'data-testid': testId,
		'data-state': waiting.state,
	}
	switch (waiting.state) {
		case 'you':
			return (
				<span
					{...props}
					className="bg-waiting text-waiting-foreground text-meta shrink-0 rounded px-1.5 font-medium"
				>
					Waiting on you
				</span>
			)
		case 'working':
			return (
				<span
					{...props}
					className="text-muted-foreground text-meta flex min-w-0 shrink items-center gap-1"
				>
					<span className="bg-primary-300 size-1.5 shrink-0 animate-pulse rounded-full" />
					<span className="truncate">
						{crewNames(waiting.working)} working…
					</span>
				</span>
			)
		case 'no-answer':
			return (
				<span {...props} className="text-muted-foreground text-meta shrink-0">
					No answer
				</span>
			)
		case 'none':
			return <span {...props} hidden />
	}
}
