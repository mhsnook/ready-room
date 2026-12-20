import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
	CircleCheck,
	CircleDashed,
	CircleMinus,
	CircleX,
	type LucideIcon,
	ScanEye,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { IconSizedLoader } from '@/components/ui/loader'
import { toastError, toastSuccess } from '@/components/ui/sonner'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import {
	displayName,
	isCrewKey,
	type CrewMessageType,
} from '../../../shared/crew'
import {
	isVerifyActive,
	VERIFY_AGENT,
	verifyStepText,
	type VerificationType,
	type VerifyStepResultType,
} from '../../../shared/verify'
import { timeLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
	latestCheck,
	useRequestVerification,
	verificationsQuery,
} from '@/lib/verify'
import { MessageImages } from './images'
import { CardFrame } from './card-fold'

// The pull request's title and every step are anyone's text, through a
// model: everything here renders them as React text, never as Markdown.

const states: Record<
	VerificationType['state'],
	{ Icon: LucideIcon | null; className: string; label: string }
> = {
	offered: {
		Icon: CircleDashed,
		className: 'text-muted-foreground',
		label: `Live; ${displayName(VERIFY_AGENT)} decides whether to check it`,
	},
	proposed: { Icon: null, className: '', label: 'Waiting for the browser' },
	running: { Icon: null, className: '', label: 'Checking on production' },
	passed: {
		Icon: CircleCheck,
		className: 'text-success-700',
		label: 'Checked on production: passed',
	},
	failed: {
		Icon: CircleX,
		className: 'text-danger-600',
		label: 'Checked on production: failed',
	},
	skipped: {
		Icon: CircleMinus,
		className: 'text-muted-foreground',
		label: 'Not checked',
	},
}

// Beside a merged pull request's ticks: its newest check's outcome, which
// opens the report, or "Verify this" when it has none.
export function CheckMark({
	at,
	live,
}: {
	at: { project: string; repo: string; number: number }
	// Every build of the merge answers with it: only then can it be checked.
	live: boolean
}) {
	const { data: checks } = useQuery(verificationsQuery())
	const [open, setOpen] = useState(false)
	const request = useRequestVerification()
	const check = latestCheck(checks, at)
	if (!checks) return null
	if (!check && !live) return null
	if (!check) {
		return (
			<Tooltip>
				<TooltipTrigger
					className="text-muted-foreground hover:text-foreground shrink-0 rounded-lg disabled:opacity-50"
					aria-label="Verify this"
					data-testid="crew-verify-request"
					disabled={request.isPending}
					onClick={() =>
						request.mutate(at, {
							onSuccess: ({ woke }) =>
								toastSuccess(
									woke
										? `Asked ${displayName(VERIFY_AGENT)} to plan a check`
										: `${displayName(VERIFY_AGENT)} will plan a check on the next run`
								),
							onError: (error) => toastError(error.message),
						})
					}
				>
					<ScanEye className="size-3.5" aria-hidden />
				</TooltipTrigger>
				<TooltipContent>Verify this on production</TooltipContent>
			</Tooltip>
		)
	}
	const { Icon, className, label } = states[check.state]
	return (
		<>
			<Tooltip>
				<TooltipTrigger
					className={cn('shrink-0 rounded-lg', className)}
					aria-label={label}
					data-testid="crew-verify-mark"
					data-state={check.state}
					onClick={() => setOpen(true)}
				>
					{Icon ? (
						<Icon className="size-3.5" aria-hidden />
					) : (
						<IconSizedLoader size={14} />
					)}
				</TooltipTrigger>
				<TooltipContent>
					{label}
					{check.reason ? `: ${check.reason}` : ''}
				</TooltipContent>
			</Tooltip>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent className="max-w-2xl">
					<DialogHeader>
						<DialogTitle>
							PR #{check.number}: {check.title}
						</DialogTitle>
						<DialogDescription>{check.repo}</DialogDescription>
					</DialogHeader>
					<div className="max-h-[70vh] overflow-y-auto">
						<CheckReport check={check} />
					</div>
					{live && !isVerifyActive(check.state) && (
						<DialogFooter className="flex-row justify-end">
							<Button
								variant="ghost"
								disabled={request.isPending}
								data-testid="crew-verify-again"
								onClick={() =>
									request.mutate(at, {
										onSuccess: () => setOpen(false),
										onError: (error) => toastError(error.message),
									})
								}
							>
								<ScanEye /> Verify again
							</Button>
						</DialogFooter>
					)}
				</DialogContent>
			</Dialog>
		</>
	)
}

const stepIcons: Record<VerifyStepResultType['status'], LucideIcon> = {
	passed: CircleCheck,
	failed: CircleX,
	skipped: CircleMinus,
}

// What a check set out to do and what each step found.
export function CheckReport({ check }: { check: VerificationType }) {
	const { label } = states[check.state]
	const by = displayName(
		check.by && isCrewKey(check.by) ? check.by : VERIFY_AGENT
	)
	return (
		<div className="space-y-3 text-sm" data-testid="crew-verify-report">
			<p className="text-muted-foreground text-xs">
				{label}
				{check.finishedAt ? ` · ${timeLabel(check.finishedAt)}` : ''}
				{check.requestedBy ? ` · asked for by ${check.requestedBy}` : ''}
				{` · commit ${check.sha.slice(0, 7)}`}
			</p>
			{check.state === 'skipped' && (
				<p>
					{check.by ? `${by} skipped it` : 'Skipped'}: {check.reason}
				</p>
			)}
			{check.plan && (
				<>
					<p>
						{check.plan.goal}{' '}
						<span className="text-muted-foreground">
							({by}, {check.plan.frame})
						</span>
					</p>
					<ol className="space-y-2">
						{check.plan.steps.map((step, index) => {
							const result = check.results?.[index]
							const Icon = result ? stepIcons[result.status] : null
							return (
								<li
									// oxlint-disable-next-line no-array-index-key -- a plan never changes once kept
									key={index}
									className="space-y-1"
									data-testid="crew-verify-step"
									data-state={result?.status ?? 'waiting'}
								>
									<div className="flex items-start gap-2">
										{Icon ? (
											<Icon
												className={cn(
													'mt-0.5 size-4 shrink-0',
													result?.status === 'passed' && 'text-success-700',
													result?.status === 'failed' && 'text-danger-600',
													result?.status === 'skipped' &&
														'text-muted-foreground'
												)}
												aria-label={result?.status}
											/>
										) : (
											<CircleDashed
												className="text-muted-foreground mt-0.5 size-4 shrink-0"
												aria-hidden
											/>
										)}
										<span className="min-w-0 break-words">
											{index + 1}. {verifyStepText(step)}
										</span>
									</div>
									{result?.detail && (
										<p className="text-danger-700 ms-6 text-xs">
											{result.detail}
										</p>
									)}
									{result?.image && (
										<div className="ms-6">
											<MessageImages images={[result.image]} align="start" />
										</div>
									)}
								</li>
							)
						})}
					</ol>
				</>
			)}
			{check.state === 'failed' && !check.results && check.reason && (
				<p className="text-danger-700">{check.reason}</p>
			)}
		</div>
	)
}

// The card a failed check posts in its project's room.
export function CheckCard({ message }: { message: CrewMessageType }) {
	return (
		<CardFrame message={message} label="Browser check failed" danger>
			<p className="text-sm font-semibold">{message.card?.title}</p>
			<CheckCardBody message={message} />
		</CardFrame>
	)
}

function CheckCardBody({ message }: { message: CrewMessageType }) {
	const { data: checks } = useQuery(verificationsQuery())
	const check = checks?.find((item) => item.id === message.card?.verification)
	return check ? (
		<>
			<p className="text-sm">{check.title}</p>
			<CheckReport check={check} />
		</>
	) : (
		<p className="text-sm">{message.body}</p>
	)
}
