import * as React from 'react'
import { Send } from 'lucide-react'

import { cn } from '@/lib/utils'
import { choosingInToolbar } from '@/lib/keyboard'
import { Button } from '@/components/ui/button'

/**
 * The text compose bar for a conversation: one bordered box holding an
 * auto-growing textarea and, beside it, the tools and the send button.
 * Modelled on shadcn's Prompt Input
 * (ui.shadcn.com/docs/ai-elements/base/prompt-input).
 *
 * Enter sends and Shift+Enter starts a new line, which is what people expect
 * from a chat box and what a plain `<Input>` cannot offer. The textarea grows
 * with the draft up to `maxRows`, then scrolls.
 */

type ComposeBarProps = Omit<
	React.ComponentProps<'form'>,
	'onSubmit' | 'onChange'
> & {
	value: string
	onValueChange: (value: string) => void
	/** Called with the trimmed draft. The caller clears `value` itself. */
	onSend: (value: string) => void
	placeholder?: string
	/** Blocks sending and dims the box — for a read-only conversation. */
	disabled?: boolean
	/** Blocks sending while a send is in flight, without dimming the draft. */
	busy?: boolean
	maxRows?: number
	/** Tools before the send button: attachment and share buttons. */
	startSlot?: React.ReactNode
	/** Above the textarea, inside the box — such as thumbnails of attachments. */
	topSlot?: React.ReactNode
	/** Lets an empty draft send, when something else (an attachment) is the message. */
	canSendEmpty?: boolean
	sendLabel?: string
	/** Accessible name for the textarea. Falls back to the placeholder. */
	inputLabel?: string
	inputTestId?: string
	sendTestId?: string
	/** Focuses the box whenever this turns true, except on a touch screen, where focus opens the keyboard, and after a choice made with the keyboard in a toolbar, which keeps focus there. */
	focusWhen?: boolean
}

const ComposeBar = ({
	className,
	value,
	onValueChange,
	onSend,
	placeholder = 'Write a message…',
	disabled = false,
	busy = false,
	maxRows = 6,
	startSlot,
	topSlot,
	canSendEmpty = false,
	sendLabel = 'Send',
	inputLabel,
	inputTestId = 'compose-bar-input',
	sendTestId = 'compose-bar-send',
	focusWhen = false,
	...props
}: ComposeBarProps) => {
	const textareaRef = React.useRef<HTMLTextAreaElement>(null)
	const canSend =
		!disabled && !busy && (canSendEmpty || value.trim().length > 0)

	// A textarea reports its content height only after its own height is
	// released, so measuring means resetting to `auto` first. There is no
	// CSS-only equivalent that also caps at a row count.
	React.useEffect(() => {
		const textarea = textareaRef.current
		if (!textarea) return
		textarea.style.height = 'auto'
		const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight) || 20
		const maxHeight = lineHeight * maxRows
		textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`
		textarea.style.overflowY =
			textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
	}, [value, maxRows])

	React.useEffect(() => {
		if (
			focusWhen &&
			!choosingInToolbar() &&
			!window.matchMedia('(pointer: coarse)').matches
		) {
			textareaRef.current?.focus()
		}
	}, [focusWhen])

	const send = () => {
		if (!canSend) return
		onSend(value.trim())
		textareaRef.current?.focus()
	}

	return (
		<form
			data-slot="compose-bar"
			onSubmit={(e) => {
				e.preventDefault()
				send()
			}}
			className={cn(
				'border-input hover:border-neutral-300 bg-card ring-ring flex w-full flex-col rounded-lg border has-[textarea:focus-visible]:border-primary-500 has-[textarea:focus-visible]:ring-1',
				disabled && 'opacity-50',
				className
			)}
			{...props}
		>
			{topSlot}
			<div className="flex items-end">
				<textarea
					ref={textareaRef}
					rows={1}
					value={value}
					disabled={disabled}
					placeholder={placeholder}
					aria-label={inputLabel ?? placeholder}
					autoComplete="off"
					data-slot="compose-bar-input"
					data-testid={inputTestId}
					onChange={(e) => onValueChange(e.target.value)}
					onKeyDown={(e) => {
						if (e.key !== 'Enter' || e.shiftKey) return
						e.preventDefault()
						send()
					}}
					className="placeholder:text-muted-foreground text-foreground md:text-body max-h-40 min-h-[2.625rem] min-w-0 flex-1 resize-none bg-transparent px-3.5 py-2.5 text-base focus-visible:outline-hidden disabled:cursor-not-allowed"
				/>
				<div
					data-slot="compose-bar-tools"
					className="flex shrink-0 items-center gap-0.5 pe-1.5 pb-1.5"
				>
					{startSlot}
					<Button
						type="submit"
						size="icon"
						disabled={!canSend}
						aria-label={sendLabel}
						data-testid={sendTestId}
						className="ms-1"
					>
						<Send />
					</Button>
				</div>
			</div>
		</form>
	)
}

export { ComposeBar }
export type { ComposeBarProps }
