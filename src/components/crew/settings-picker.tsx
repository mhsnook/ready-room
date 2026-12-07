import type { ReactNode } from 'react'

// A row of links to pick one project or one agent on Settings; it scrolls
// sideways on a phone rather than wrapping.
export function PickerRow({
	label,
	children,
}: {
	label: string
	children: ReactNode
}) {
	return (
		<nav aria-label={label} className="-mx-4 flex gap-1 overflow-x-auto px-4">
			{children}
		</nav>
	)
}

export const pickerLink =
	'text-muted-foreground hover:bg-neutral-100 hover:text-foreground data-[status=active]:bg-neutral-200/70 data-[status=active]:text-foreground flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1 text-sm whitespace-nowrap'
