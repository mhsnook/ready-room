import { type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { Input } from '@/components/ui/input'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'

// A row of links to pick one project, one agent or one kind on Settings; it
// scrolls sideways on a phone rather than wrapping.
export function PickerRow({
	label,
	children,
}: {
	label: string
	children: ReactNode
}) {
	const ref = useActiveInView<HTMLElement>()
	return (
		<nav
			ref={ref}
			aria-label={label}
			className="-mx-4 flex gap-1 overflow-x-auto px-4"
		>
			{children}
		</nav>
	)
}

// A row that scrolls sideways keeps its current link in view after each
// navigation, so on a phone the tab or the agent you are on is never off the
// edge.
export function useActiveInView<T extends HTMLElement>(): RefObject<T | null> {
	const ref = useRef<T>(null)
	const href = useRouterState({ select: (state) => state.location.href })
	useEffect(() => {
		ref.current
			?.querySelector('[aria-current="page"]')
			?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}, [href])
	return ref
}

export const pickerLink =
	'text-muted-foreground hover:bg-neutral-100 hover:text-foreground data-[status=active]:bg-neutral-200/70 data-[status=active]:text-foreground flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1 text-sm whitespace-nowrap'

export type FilterOption = { value: string; label: string }

// Whose rows to show: '' is everyone's.
export function OwnerFilter({
	value,
	options,
	onChange,
}: {
	value: string | undefined
	options: Array<FilterOption>
	onChange: (owner: string | undefined) => void
}) {
	return (
		<Select
			value={value ?? ''}
			onValueChange={(owner) => onChange((owner as string) || undefined)}
			items={options}
		>
			<SelectTrigger
				className="h-9 w-full border sm:w-56"
				aria-label="Whose"
				data-testid="settings-owner"
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

export function SearchFilter({
	value,
	onChange,
}: {
	value: string | undefined
	onChange: (q: string | undefined) => void
}) {
	return (
		<Input
			type="search"
			value={value ?? ''}
			onChange={(event) => onChange(event.target.value || undefined)}
			placeholder="Search"
			aria-label="Search"
			className="h-9 min-w-40 flex-1"
			data-testid="settings-search"
		/>
	)
}
