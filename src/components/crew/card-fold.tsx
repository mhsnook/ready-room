import {
	createContext,
	useContext,
	useLayoutEffect,
	useRef,
	useState,
	type ReactNode,
	type Ref,
} from 'react'
import { Check, ChevronRight, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { toastError, toastSuccess } from '@/components/ui/sonner'
import { timeOrDay } from '@/lib/format'
import { openingLines } from '../../../shared/blocks'
import {
	waitsOnAdmin,
	type CardType,
	type CrewMessageType,
} from '../../../shared/crew'
import { RETIRED } from '../../../shared/weekly'
import { WaitingChip } from './waiting-chip'

// Where a card stands: it waits on the admin, it has nothing to answer and
// no answer yet, or it was answered (picked, filed, dismissed, replaced).
type PhaseType = 'waiting' | 'notice' | 'resolved'

export const cardStates = [
	'waiting-open',
	'waiting-folded',
	'notice-open',
	'notice-folded',
	'resolved-open',
	'resolved-folded',
] as const
export type CardStateType = (typeof cardStates)[number]

export const cardPhase = (message: CrewMessageType): PhaseType =>
	message.answer ? 'resolved' : waitsOnAdmin(message) ? 'waiting' : 'notice'

// `byHand` is the admin's own open or fold, which wins until the phase moves.
export const cardOpen = (
	phase: PhaseType,
	current: boolean,
	arrivesFolded: boolean,
	byHand: boolean | null
) => byHand ?? (phase !== 'resolved' && current && !arrivesFolded)

// False for a card outside its conversation's last turn. A card shown
// outside a timeline, such as in Open with you, is current.
export const CardCurrent = createContext(true)

export const CardResolved = createContext(false)

// True inside an answered card, whose controls are read-only.
export const useCardResolved = () => useContext(CardResolved)

// `what` is the link's text on a filed card.
export function answerOutcome(answer: NonNullable<CrewMessageType['answer']>) {
	const when = timeOrDay(answer.at)
	if (answer.actionId === RETIRED.id) return { what: RETIRED.label, who: when }
	return {
		what:
			answer.actionId === 'dismiss'
				? 'Dismissed'
				: answer.url
					? answer.label
					: `Chose “${answer.label}”`,
		who: `${answer.by}, ${when}`,
	}
}

// What a folded card shows beyond its label. Each kind may give its own;
// the defaults are the card's title, or its opening line, and its answer.
export type CardSummaryType = {
	title?: string | null
	outcome?: string | null
	excerpt?: string
	// For a kind that runs long, folded even when it is new.
	arrivesFolded?: boolean
}

// Every card's frame. It folds to a summary once the card no longer waits,
// or once its conversation has moved past it, and the admin can open or
// fold it again. `brief` is what Copy brief copies, the parts it has.
export function CardFrame({
	message,
	label,
	brief,
	session,
	summary,
	danger = false,
	children,
}: {
	message: CrewMessageType
	label: string | undefined
	brief?: Array<string | null | undefined>
	session?: ReactNode
	summary?: CardSummaryType
	danger?: boolean
	children: ReactNode
}) {
	const current = useContext(CardCurrent)
	const phase = cardPhase(message)
	const [byHand, setByHand] = useState<{
		phase: PhaseType
		open: boolean
	} | null>(null)
	const open = cardOpen(
		phase,
		current,
		!!summary?.arrivesFolded,
		byHand?.phase === phase ? byHand.open : null
	)
	const trigger = useRef<HTMLButtonElement>(null)
	const root = useRef<HTMLDivElement>(null)
	const touched = useRef(false)
	const shownPhase = useRef(phase)
	// The button the admin answered with is gone by now, so focus would
	// fall to the page: it goes to the summary, which sits where the card's
	// top was.
	useLayoutEffect(() => {
		if (shownPhase.current === phase) return
		shownPhase.current = phase
		const active = document.activeElement
		const refocus =
			!active || active === document.body
				? touched.current
				: !!root.current?.contains(active)
		touched.current = false
		if (!refocus) return
		trigger.current?.focus({ preventScroll: true })
		trigger.current?.scrollIntoView({ block: 'nearest' })
	}, [phase])
	const copy = brief?.filter(Boolean).join('\n\n')
	const answered = message.answer && answerOutcome(message.answer)
	return (
		<CardResolved value={phase === 'resolved'}>
			<CardShell
				phase={phase}
				open={open}
				kind={message.card?.kind ?? 'know'}
				label={label}
				title={
					summary?.title ??
					message.card?.title ??
					openingLines(message.body, 120)
				}
				outcome={
					summary?.outcome ??
					(answered ? `${answered.what} · ${answered.who}` : null)
				}
				excerpt={summary?.excerpt}
				danger={danger}
				extras={
					<>
						{session}
						{copy && <CopyBrief text={copy} />}
					</>
				}
				rootRef={root}
				triggerRef={trigger}
				onTouch={() => {
					touched.current = true
					// A card the admin is working in stays open when a new
					// message arrives, or the note they are typing unmounts.
					if (open && !(byHand?.phase === phase && byHand.open))
						setByHand({ phase, open: true })
				}}
				onOpenChange={(next) => setByHand({ phase, open: next })}
			>
				{children}
			</CardShell>
		</CardResolved>
	)
}

// The frame as drawn for one state. Folded, the summary is the whole card
// and a button; open, the same button is the header, so focus stays on it.
export function CardShell({
	phase,
	open,
	kind,
	label,
	title,
	outcome,
	excerpt,
	danger,
	extras,
	rootRef,
	triggerRef,
	onTouch,
	onOpenChange,
	children,
}: {
	phase: PhaseType
	open: boolean
	kind: CardType['kind']
	label: string | undefined
	title: string | null
	outcome: string | null
	excerpt?: string
	danger: boolean
	extras: ReactNode
	rootRef?: Ref<HTMLDivElement>
	triggerRef?: Ref<HTMLButtonElement>
	onTouch?: () => void
	onOpenChange?: (open: boolean) => void
	children: ReactNode
}) {
	const resolved = phase === 'resolved'
	const state: CardStateType = `${phase}-${open ? 'open' : 'folded'}`
	return (
		<Collapsible
			ref={rootRef}
			open={open}
			onOpenChange={onOpenChange}
			className={cn(
				'w-full max-w-xl rounded-lg border',
				open ? 'space-y-2 p-3' : 'px-3 py-2',
				resolved ? 'bg-muted border-transparent' : 'bg-card',
				danger && !resolved && 'border-danger-200'
			)}
			data-testid="room-card"
			data-key={kind}
			data-state={state}
			onPointerDownCapture={onTouch}
			onKeyDownCapture={onTouch}
		>
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<CollapsibleTrigger
					ref={triggerRef}
					className={cn(
						'group/fold focus-visible:ring-ring/50 -m-1 flex min-w-0 flex-1 basis-48 flex-col items-start gap-0.5 rounded p-1 text-start outline-none focus-visible:ring-2',
						!open && 'hover:bg-primary-50'
					)}
					data-testid="room-card-fold"
				>
					<span className="flex w-full min-w-0 items-center gap-1.5">
						<ChevronRight
							aria-hidden
							className="text-muted-foreground size-3.5 shrink-0 transition-transform group-data-[panel-open]/fold:rotate-90 rtl:rotate-180"
						/>
						<span className="sr-only">{open ? 'Fold: ' : 'Open: '}</span>
						{phase === 'waiting' && (
							<WaitingChip
								waiting={{ state: 'you', working: [] }}
								testId="room-card-waiting"
							/>
						)}
						<span
							className={cn(
								'min-w-0 text-xs font-medium',
								danger && !resolved
									? 'text-danger-700'
									: 'text-muted-foreground'
							)}
						>
							{label}
							{!open && outcome && (
								<span className="font-normal" data-testid="room-card-outcome">
									{' · '}
									{outcome}
								</span>
							)}
						</span>
					</span>
					{!open && title && (
						<span
							className={cn(
								'block w-full truncate ps-5 text-sm',
								resolved ? 'text-muted-foreground' : 'font-semibold'
							)}
						>
							{title}
						</span>
					)}
					{!open && excerpt && (
						<span className="text-muted-foreground line-clamp-3 block ps-5 text-sm">
							{excerpt}
						</span>
					)}
				</CollapsibleTrigger>
				{open && (
					<div className="ms-auto flex items-center gap-1">{extras}</div>
				)}
			</div>
			<CollapsibleContent className="space-y-2">{children}</CollapsibleContent>
		</Collapsible>
	)
}

// Copies a card's text, for pasting into a Claude Code session.
function CopyBrief({ text }: { text: string }) {
	const [copied, setCopied] = useState(false)
	return (
		<Button
			variant="ghost"
			size="sm"
			className="text-muted-foreground h-7 px-2 shadow-none"
			data-testid="crew-card-copy"
			onClick={() =>
				void navigator.clipboard.writeText(text).then(
					() => {
						setCopied(true)
						toastSuccess('Brief copied')
					},
					(error: Error) => toastError(error.message)
				)
			}
		>
			{copied ? <Check /> : <Copy />} Copy brief
		</Button>
	)
}
