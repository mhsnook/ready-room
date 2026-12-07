import { Toolbar as ToolbarPrimitive } from '@base-ui/react/toolbar'

/**
 * A row or column of items that the arrow keys move focus among, with one
 * Tab stop for the whole set. Base UI's Toolbar
 * (base-ui.com/react/components/toolbar).
 */
const Toolbar = (props: ToolbarPrimitive.Root.Props) => (
	<ToolbarPrimitive.Root data-slot="toolbar" {...props} />
)

/**
 * A link in a toolbar. Space opens it as Enter does, as it would a button.
 */
const ToolbarLink = ({ onKeyDown, ...props }: ToolbarPrimitive.Link.Props) => (
	<ToolbarPrimitive.Link
		data-slot="toolbar-link"
		onKeyDown={(event) => {
			onKeyDown?.(event)
			if (event.key !== ' ') return
			event.preventDefault()
			event.currentTarget.click()
		}}
		{...props}
	/>
)

export { Toolbar, ToolbarLink }
