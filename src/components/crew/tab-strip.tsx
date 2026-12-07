import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { arrowKeys, choosingByKeyboard } from '@/lib/keyboard'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { chromeIconButton, MobileSidebarButton } from './crew-sidebar'
import { WaitingDot } from './crew-parts'

type SearchUpdate = (prev: Record<string, unknown>) => Record<string, unknown>

export type TabItem = {
	key: string
	// Applied to the search of the route that shows the strip.
	search: SearchUpdate
	title: string
	favicon: ReactNode
	selected: boolean
	dot?: 'unread' | 'waiting' | null
	// Without it the tab is pinned.
	onDismiss?: () => void
}

// A room's tabs, as a browser's, joined to the page by the selected tab.
export function TabStrip({
	label,
	tabs,
	newTab,
	actions,
}: {
	label: string
	tabs: Array<TabItem>
	newTab?: { label: string; search: SearchUpdate }
	actions?: ReactNode
}) {
	return (
		<nav
			aria-label={label}
			className="bg-chrome text-chrome-foreground flex h-10 shrink-0 items-end gap-1 pe-1.5"
			data-testid="tab-strip"
		>
			<MobileSidebarButton className="hover:bg-chrome-active hover:text-chrome-foreground ms-1 mb-1 size-8 shrink-0" />
			<div
				className="flex min-w-0 [scrollbar-width:none] items-end overflow-x-auto px-2 md:ps-3"
				data-arrow-list
			>
				{tabs.map((tab, index) => {
					const before = tabs[index - 1]
					return (
						<Fragment key={tab.key}>
							{before && (
								<span
									aria-hidden
									className={cn(
										'bg-chrome-border mb-2 h-4 w-px shrink-0',
										(tab.selected || before.selected) && 'invisible'
									)}
								/>
							)}
							<Tab tab={tab} />
						</Fragment>
					)
				})}
			</div>
			{newTab && (
				<Tooltip>
					<TooltipTrigger
						render={
							<Link
								to="."
								search={newTab.search}
								aria-label={newTab.label}
								className={cn(chromeIconButton, 'mb-1')}
								data-testid="tab-new"
							/>
						}
					>
						<Plus />
					</TooltipTrigger>
					<TooltipContent side="bottom">{newTab.label}</TooltipContent>
				</Tooltip>
			)}
			<div className="ms-auto mb-1 flex shrink-0 items-center gap-0.5">
				{actions}
			</div>
		</nav>
	)
}

function Tab({ tab }: { tab: TabItem }) {
	const ref = useRef<HTMLDivElement>(null)
	const link = useRef<HTMLAnchorElement>(null)
	useEffect(() => {
		if (!tab.selected) return
		ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		// A thread chosen from the keyboard by a link that is now hidden, as one
		// in General's timeline is, leaves the cursor on its tab, not nowhere.
		const active = document.activeElement
		if (
			choosingByKeyboard() &&
			(!active || active === document.body || !active.checkVisibility())
		) {
			link.current?.focus()
		}
	}, [tab.selected])
	return (
		<div
			ref={ref}
			className={cn(
				'group/tab relative flex h-8 min-w-0 shrink-0 items-center gap-2 rounded-t-lg ps-2.5 pe-1.5 text-[13px]',
				tab.onDismiss ? 'w-36 md:w-44 md:shrink lg:w-52' : 'pe-3',
				tab.selected
					? 'tab-feet text-foreground z-10 bg-neutral-50 font-semibold'
					: 'hover:bg-chrome-active/70'
			)}
			data-testid="tab"
			data-key={tab.key}
		>
			<span className="flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5">
				{tab.favicon}
			</span>
			<Link
				ref={link}
				to="."
				search={tab.search}
				title={tab.title}
				aria-current={tab.selected ? 'page' : undefined}
				tabIndex={tab.selected ? 0 : -1}
				data-arrow-item
				onKeyDown={arrowKeys('horizontal')}
				className="focus-visible:after:ring-ring min-w-0 flex-1 truncate outline-none after:absolute after:inset-0 after:rounded-t-lg focus-visible:after:ring-2"
			>
				{tab.title}
			</Link>
			{tab.dot && !tab.selected && (
				<span data-testid="tab-dot" data-key={tab.dot} className="flex">
					{tab.dot === 'waiting' ? (
						<WaitingDot title="Waiting on you" testId="tab-waiting" />
					) : (
						<span className="bg-chrome-accent size-2 shrink-0 rounded-full">
							<span className="sr-only">Something new</span>
						</span>
					)}
				</span>
			)}
			{tab.onDismiss && (
				<button
					type="button"
					aria-label={`Take ${tab.title} off the strip`}
					title="Take off the strip"
					className={cn(
						'relative z-10 grid size-5 shrink-0 place-items-center rounded-sm [&_svg]:size-3.5',
						tab.selected
							? 'text-muted-foreground hover:text-foreground hover:bg-neutral-200'
							: 'text-chrome-muted hover:bg-chrome-border hover:text-chrome-foreground'
					)}
					data-testid="tab-dismiss"
					onClick={tab.onDismiss}
				>
					<X />
				</button>
			)}
		</div>
	)
}
