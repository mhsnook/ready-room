import { ExternalLink } from 'lucide-react'
import { safeUrl } from '@/lib/refs'
import type { GithubEventType } from '../../../shared/crew'

// The top of a closed pull request's follow-up thread: its title, what it
// did, in the thread's context, and its link. The title is anyone's text on
// a public repository, so it is plain text.
export function PullRequestTop({
	event,
	summary,
}: {
	event: GithubEventType
	summary: string | null
}) {
	const url = safeUrl(event.url)
	const label = `Pull request #${event.number}, ${event.action}`
	return (
		<header
			className="mx-auto w-full max-w-3xl space-y-1 px-4 pt-5 md:px-7"
			data-testid="thread-pull-request"
			data-state={event.action}
			data-key={event.number}
		>
			<h2 className="text-lg font-semibold">{event.title}</h2>
			{summary && (
				<p className="text-sm" data-testid="thread-pull-request-summary">
					{summary}
				</p>
			)}
			{url ? (
				<a
					href={url}
					target="_blank"
					rel="noreferrer"
					className="text-primary-700 inline-flex items-center gap-1 text-xs hover:underline"
				>
					{label}
					<ExternalLink className="size-3" />
				</a>
			) : (
				<span className="text-muted-foreground text-xs">{label}</span>
			)}
		</header>
	)
}
