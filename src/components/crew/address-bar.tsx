import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { MobileSidebarButton } from './crew-sidebar'

// A room's header: a white bar with the room's name, one line about it, and
// the room's buttons at its end.
export function AddressBar({
	icon,
	title,
	about,
	menu = true,
	children,
}: {
	icon: ReactNode
	title: ReactNode
	about: string
	// The phone's button to the crew list, which a tab strip carries instead.
	menu?: boolean
	children?: ReactNode
}) {
	return (
		<header className="flex shrink-0 items-center gap-1 px-2 pt-2 pb-1 md:px-3">
			{menu && <MobileSidebarButton />}
			<div className="bg-card @container flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg border ps-3 pe-1">
				<span className="text-muted-foreground flex shrink-0 [&_svg]:size-4">
					{icon}
				</span>
				<h1 className="min-w-0 shrink truncate text-sm font-semibold">
					{title}
				</h1>
				<p className="text-muted-foreground min-w-0 flex-1 truncate text-[13px] @max-md:hidden">
					{about}
				</p>
				<div className="ms-auto flex shrink-0 items-center gap-0.5">
					{children}
				</div>
			</div>
		</header>
	)
}

// An icon button in a room's header, with its label as a tooltip. While its
// panel is open it shows pressed.
export function AddressBarButton({
	label,
	pressed,
	onClick,
	testId,
	className,
	children,
}: {
	label: string
	pressed: boolean
	onClick: () => void
	testId: string
	className?: string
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
						className={cn('h-7 min-w-7 gap-1 px-1.5', className)}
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
