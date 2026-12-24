import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'

// Where a line of a thread goes: an agent, a project, or nowhere.
export function DestinationPicker<T>({
	label,
	placeholder,
	value,
	options,
	keyOf,
	nameOf,
	onChoose,
}: {
	label: string
	// Shown while `value` is null.
	placeholder?: string
	value: T | null
	options: ReadonlyArray<T>
	keyOf: (option: T) => string
	nameOf: (option: T) => string
	onChoose: (option: T) => void
}) {
	const items = options.map((option) => ({
		value: keyOf(option),
		label: nameOf(option),
	}))
	return (
		<Select
			value={value === null ? null : keyOf(value)}
			items={items}
			onValueChange={(key) => {
				const chosen = options.find((option) => keyOf(option) === key)
				if (chosen) onChoose(chosen)
			}}
		>
			<SelectTrigger className="text-meta h-8 w-auto gap-1" aria-label={label}>
				<SelectValue placeholder={placeholder} />
			</SelectTrigger>
			<SelectContent>
				{items.map((item) => (
					<SelectItem key={item.value} value={item.value}>
						{item.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
