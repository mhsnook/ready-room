import type { ReactNode } from 'react'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
	Check,
	CheckCheck,
	CircleCheck,
	CircleDot,
	GitMerge,
	GitPullRequest,
	GitPullRequestClosed,
	type LucideIcon,
	X,
} from 'lucide-react'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
	GITHUB_CLOSED_DAYS,
	githubRef,
	mainRepo,
	mergeTicksOf,
	projectOfPlace,
	sameRepo,
	type CrewMessageType,
	type GithubDeployType,
	type GithubEventType,
	type GithubItemType,
	type MergeTicksType,
	type ProjectType,
} from '../../../shared/crew'
import { githubLogQuery } from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { dayLabel, timeLabel } from '@/lib/format'
import { verifyOrigin } from '../../../shared/verify'
import { issuePrompt } from '@/lib/claude-session'
import { ClaudeSessionLink } from './claude-session-link'
import { CheckMark } from './verify-parts'
import { Empty, Section } from './workspace-parts'

// Titles and labels are anyone's text on a public repository. Everything
// here renders them as React text, never through CrewText's Markdown.

const icons: Record<
	GithubItemType['kind'],
	Record<GithubItemType['state'] | GithubEventType['action'], LucideIcon>
> = {
	issue: {
		open: CircleDot,
		opened: CircleDot,
		reopened: CircleDot,
		closed: CircleCheck,
		merged: GitMerge,
	},
	pr: {
		open: GitPullRequest,
		opened: GitPullRequest,
		reopened: GitPullRequest,
		closed: GitPullRequestClosed,
		merged: GitMerge,
	},
}

// The server only keeps github.com links; this holds if one slips through.
const safeUrl = (url: string) =>
	url.startsWith('https://github.com/') ? url : undefined

const itemPrompt = (item: GithubItemType) =>
	issuePrompt({
		repo: item.repo,
		number: item.number,
		title: item.title,
		url: item.url,
	})

// The room's lines for GitHub events, in a timeline: one quiet line each.
export function GithubLines({
	messages,
	messageExtra,
}: {
	messages: Array<CrewMessageType>
	messageExtra?: (message: CrewMessageType) => ReactNode
}) {
	const { data: log } = useQuery(githubLogQuery())
	const { data: projects } = useQuery(projectsQuery())
	const deploys = log?.deploys ?? []
	// The room keeps builds only since deploysSince; an older line has
	// nothing to tick.
	const deploysSince = log?.deploysSince ?? ''
	const projectKey = messages[0] && projectOfPlace(messages[0].place)
	const project = projects?.find((item) => item.key === projectKey)
	const main = project ? mainRepo(project) : null
	return (
		<ul
			className="text-muted-foreground space-y-1 text-xs"
			data-testid="crew-github-lines"
		>
			{messages.map((message) => {
				const event = message.github
				if (!event) return null
				const Icon = icons[event.kind][event.action]
				// A line from before projects kept several repositories has no
				// repo: it is the main repository's.
				const repo = event.repo ?? main
				const builds = deploys.filter(
					(deploy) =>
						deploy.sha === event.sha &&
						deploy.project === projectKey &&
						(!repo || sameRepo(deploy.repo, repo))
				)
				const ticked =
					event.action === 'merged' && !!event.sha && message.at >= deploysSince
				return (
					<li
						key={message.id}
						data-testid="crew-github-line"
						data-key={message.id}
					>
						<div className="flex min-w-0 items-center gap-2">
							<Icon className="size-3.5 shrink-0" aria-hidden />
							<a
								href={safeUrl(event.url)}
								target="_blank"
								rel="noreferrer"
								className="text-foreground shrink-0 font-medium hover:underline"
							>
								{githubRef(
									event,
									repo && main && !sameRepo(repo, main) ? repo : ''
								)}{' '}
								{event.action}
							</a>
							<span className="min-w-0 truncate" title={event.title}>
								{event.title}
							</span>
							<span className="ms-auto shrink-0">{timeLabel(message.at)}</span>
							{ticked && <MergeTicks mergedAt={message.at} deploys={builds} />}
							{ticked &&
								repo &&
								projectKey &&
								verifyOrigin(project?.url ?? null, import.meta.env.DEV) && (
									<CheckMark
										at={{ project: projectKey, repo, number: event.number }}
										live={mergeTicksOf(builds) === 'live'}
									/>
								)}
						</div>
						{messageExtra?.(message)}
					</li>
				)
			})}
		</ul>
	)
}

const ticks: Record<
	MergeTicksType,
	{ Icon: LucideIcon; className: string; label: string }
> = {
	merged: { Icon: Check, className: '', label: 'Merged' },
	built: { Icon: CheckCheck, className: '', label: 'Merged and deployed' },
	live: {
		Icon: CheckCheck,
		className: 'text-info-600',
		label: 'Merged, deployed and live',
	},
	failed: {
		Icon: X,
		className: 'text-danger-600',
		label: 'Merged, but a build failed',
	},
}

const outcomeLabels: Record<GithubDeployType['outcome'], string> = {
	deployed: 'deployed',
	failed: 'build failed',
	cancelled: 'build cancelled',
}

const deployLine = (deploy: GithubDeployType) =>
	[
		`${deploy.worker} ${outcomeLabels[deploy.outcome]} ${timeLabel(deploy.builtAt)}`,
		deploy.liveAt
			? `live ${timeLabel(deploy.liveAt)}`
			: deploy.outcome === 'deployed'
				? 'not live yet'
				: null,
	]
		.filter(Boolean)
		.join(' · ')

// One tick when the pull request merged, two once Workers Builds deployed its
// commit, and blue once each Worker answers with it. The tooltip has each step.
function MergeTicks({
	mergedAt,
	deploys,
}: {
	mergedAt: string
	deploys: Array<GithubDeployType>
}) {
	const state = mergeTicksOf(deploys)
	const { Icon, className, label } = ticks[state]
	return (
		<Tooltip>
			<TooltipTrigger
				className={cn('shrink-0 rounded-lg', className)}
				aria-label={label}
				data-testid="crew-github-ticks"
				data-state={state}
			>
				<Icon className="size-3.5" aria-hidden />
			</TooltipTrigger>
			<TooltipContent>
				<ul className="space-y-0.5">
					<li>Merged {timeLabel(mergedAt)}</li>
					{deploys.length ? (
						deploys.map((deploy) => (
							<li key={deploy.worker}>{deployLine(deploy)}</li>
						))
					) : (
						<li>Waiting for Workers Builds</li>
					)}
				</ul>
			</TooltipContent>
		</Tooltip>
	)
}

// One project's GitHub log, in its room's details: open pull requests, then
// what closed lately, then open issues.
export function GithubLogSection({ project }: { project: ProjectType }) {
	const { data: log } = useSuspenseQuery(githubLogQuery())
	const items = log.items.filter((item) => item.project === project.key)
	const open = items.filter((item) => item.state === 'open')
	const prs = open.filter((item) => item.kind === 'pr')
	const issues = open.filter((item) => item.kind === 'issue')
	const closed = items.filter((item) => item.state !== 'open')
	const repos = log.repos.filter((repo) => repo.project === project.key)
	const unfilled = repos.filter((repo) => !repo.checkedAt)
	const filled = repos
		.map((repo) => repo.checkedAt)
		.filter((at) => at !== null)
		.toSorted()
	const list = (list: Array<GithubItemType>, empty: string) => (
		<ItemList items={list} empty={empty} main={mainRepo(project)} />
	)
	return (
		<div className="space-y-5" data-testid="github-log" data-key={project.key}>
			<Section title={`Open pull requests on GitHub · ${prs.length}`}>
				{list(prs, 'No pull request is open.')}
			</Section>
			<Section title={`Closed lately · ${closed.length}`}>
				{list(closed, `Nothing closed in the last ${GITHUB_CLOSED_DAYS} days.`)}
			</Section>
			<Section title={`Open issues · ${issues.length}`}>
				{list(issues, 'No issue is open.')}
			</Section>
			<p className="text-muted-foreground text-xs">
				{unfilled.length
					? `Not filled from GitHub yet: ${unfilled.map((repo) => repo.repo).join(', ')}. GitHub’s webhook adds what changes.`
					: filled[0]
						? `Filled from GitHub ${dayLabel(filled[0])}, ${timeLabel(filled[0])}. GitHub’s webhook keeps it current.`
						: null}
			</p>
		</div>
	)
}

const LIST_MAX = 30

function ItemList({
	items,
	empty,
	main,
}: {
	items: Array<GithubItemType>
	empty: string
	// The project's main repository: an item elsewhere names its repository.
	main: string | null
}) {
	if (!items.length) return <Empty>{empty}</Empty>
	const more = items.length - LIST_MAX
	return (
		<ul className="bg-card divide-y rounded border text-sm">
			{items.slice(0, LIST_MAX).map((item) => {
				const Icon = icons[item.kind][item.state]
				return (
					<li
						key={`${item.repo}#${item.number}`}
						className="flex items-start gap-2.5 px-4 py-2.5"
						data-testid="github-item"
						data-key={`${item.repo}#${item.number}`}
					>
						<Icon
							className="text-muted-foreground mt-0.5 size-4 shrink-0"
							aria-hidden
						/>
						<div className="min-w-0">
							<a
								href={safeUrl(item.url)}
								target="_blank"
								rel="noreferrer"
								className="hover:underline"
							>
								<span className="text-muted-foreground me-1.5">
									{githubRef(
										item,
										main && !sameRepo(item.repo, main) ? item.repo : ''
									)}
								</span>
								{item.title}
							</a>
							<GithubItemMeta item={item} />
						</div>
						{item.state === 'open' && (
							<ClaudeSessionLink
								compact
								className="ms-auto mt-0.5"
								prompt={itemPrompt(item)}
								repo={item.repo}
							/>
						)}
					</li>
				)
			})}
			{more > 0 && (
				<li className="text-muted-foreground px-4 py-2.5 text-xs">
					And {more} more on GitHub.
				</li>
			)}
		</ul>
	)
}

function GithubItemMeta({ item }: { item: GithubItemType }) {
	if (!item.labels.length && !item.milestone) return null
	return (
		<p className="text-muted-foreground text-xs">
			{[
				...item.labels,
				...(item.milestone ? [`milestone ${item.milestone}`] : []),
			].join(' · ')}
		</p>
	)
}

// GitHub's colours: a closed issue was finished, a closed pull request was
// turned down.
const stateClasses: Record<
	GithubItemType['kind'],
	Record<GithubItemType['state'], string>
> = {
	issue: {
		open: 'bg-success-100 text-success-800',
		closed: 'bg-primary-100 text-primary-800',
		merged: 'bg-primary-100 text-primary-800',
	},
	pr: {
		open: 'bg-success-100 text-success-800',
		closed: 'bg-danger-100 text-danger-800',
		merged: 'bg-primary-100 text-primary-800',
	},
}

// The hover card for a "#854" in an agent's text. It mounts only while the
// card is open, so the log loads on the first hover, not with the page.
export function GithubItemCard({
	number,
	repo,
}: {
	number: number
	repo: string
}) {
	const { data: log, isPending } = useQuery(githubLogQuery())
	if (isPending) return <p className="text-muted-foreground">Loading…</p>
	const item = log?.items.find(
		(entry) => entry.number === number && sameRepo(entry.repo, repo)
	)
	if (!item) {
		return (
			<p className="text-muted-foreground">
				{repo} #{number} is not in the room’s copy of GitHub, which keeps what
				is open and what closed in the last {GITHUB_CLOSED_DAYS} days.
			</p>
		)
	}
	const Icon = icons[item.kind][item.state]
	return (
		<div className="space-y-2">
			<div className="text-muted-foreground flex items-center gap-2 text-xs">
				<span
					className={cn(
						'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-medium capitalize',
						stateClasses[item.kind][item.state]
					)}
				>
					<Icon className="size-3.5" aria-hidden />
					{item.state}
				</span>
				<span className="truncate">
					{repo} {githubRef(item)}
				</span>
				<span className="ms-auto shrink-0">
					{dayLabel(item.closedAt ?? item.updatedAt)}
				</span>
			</div>
			<p className="font-medium">{item.title}</p>
			<GithubItemMeta item={item} />
			{item.state === 'open' && (
				<ClaudeSessionLink prompt={itemPrompt(item)} repo={item.repo} />
			)}
		</div>
	)
}

// Every project's log, for the product manager's room, which keeps the
// milestones and epics of them all.
export function GithubLogsByProject() {
	const { data: projects } = useSuspenseQuery(projectsQuery())
	const withRepos = projects.filter((project) => project.repos.length)
	if (!withRepos.length) {
		return <Empty>No project has a repository yet.</Empty>
	}
	return (
		<div className="space-y-8">
			{withRepos.map((project) => (
				<div key={project.key} className="space-y-3">
					<h3 className="font-semibold">{project.name}</h3>
					<GithubLogSection project={project} />
				</div>
			))}
		</div>
	)
}
