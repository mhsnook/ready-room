import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { NEW_THREAD } from '@/lib/room-tabs'
import { MobileSidebarButton } from './crew-sidebar'

export type TabItem = {
	key: string
	// The `thread` search param the tab selects; none for General.
	thread?: string
	title: string
	favicon: ReactNode
	selected: boolean
	dot?: 'unread' | 'waiting' | null
	onSelect?: () => void
	// Without it the tab is pinned.
	onDismiss?: () => void
}

// A room's tabs, as a browser's: dark like the sidebar, with the selected
// tab in the page's colour, joined to the page. Each tab sets `thread` in
// the current route's search, so any room whose route takes it can use one.
export function TabStrip({
	label,
	tabs,
	newTab,
	actions,
}: {
	label: string
	tabs: Array<TabItem>
	// What + says; without it there is no +.
	newTab?: string
	actions?: ReactNode
}) {
	return (
		<nav
			aria-label={label}
			className="bg-chrome text-chrome-foreground flex h-10 shrink-0 items-end gap-1 pe-1.5"
			data-testid="tab-strip"
		>
			<MobileSidebarButton className="hover:bg-chrome-active hover:text-chrome-foreground ms-1 mb-1 size-8 shrink-0" />
			<div className="flex min-w-0 [scrollbar-width:none] items-end overflow-x-auto px-2 md:ps-3">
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
								search={(prev: Record<string, unknown>) => ({
									...prev,
									thread: NEW_THREAD,
								})}
								aria-label={newTab}
								className="text-chrome-muted hover:bg-chrome-active hover:text-chrome-foreground mb-1 grid size-7 shrink-0 place-items-center rounded-md [&_svg]:size-4"
								data-testid="tab-new"
							/>
						}
					>
						<Plus />
					</TooltipTrigger>
					<TooltipContent side="bottom">{newTab}</TooltipContent>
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
	useEffect(() => {
		if (tab.selected) {
			ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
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
			data-key={tab.thread ?? 'general'}
		>
			<span className="flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5">
				{tab.favicon}
			</span>
			<Link
				to="."
				search={(prev: Record<string, unknown>) => {
					const { thread: _, ...rest } = prev
					return tab.thread ? { ...rest, thread: tab.thread } : rest
				}}
				title={tab.title}
				aria-current={tab.selected ? 'page' : undefined}
				onClick={tab.onSelect}
				className="focus-visible:after:ring-ring min-w-0 flex-1 truncate outline-none after:absolute after:inset-0 after:rounded-t-lg focus-visible:after:ring-2"
			>
				{tab.title}
			</Link>
			{tab.dot && !tab.selected && (
				<span
					className={cn(
						'size-2 shrink-0 rounded-full',
						tab.dot === 'waiting' ? 'bg-amber-200' : 'bg-chrome-accent'
					)}
					data-testid="tab-dot"
					data-key={tab.dot}
				>
					<span className="sr-only">
						{tab.dot === 'waiting' ? 'Waiting on you' : 'Something new'}
					</span>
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
							? 'text-muted-foreground hover:bg-neutral-200 hover:text-foreground'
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

// An icon button at the strip's end, with its count beside the icon.
export function StripButton({
	label,
	pressed,
	onClick,
	testId,
	children,
}: {
	label: string
	pressed: boolean
	onClick: () => void
	testId: string
	children: ReactNode
}) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						variant="ghost"
						aria-pressed={pressed}
						data-testid={testId}
						className="text-chrome-foreground hover:bg-chrome-active hover:text-chrome-foreground aria-pressed:bg-chrome-active aria-pressed:text-chrome-accent h-7 min-w-7 gap-1 px-1.5"
						onClick={onClick}
					/>
				}
			>
				<span className="sr-only">{label}</span>
				{children}
			</TooltipTrigger>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	)
}
