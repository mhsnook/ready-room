import { useRef, useState } from 'react'
import { THREAD_TITLE_MAX } from '../../../shared/crew'
import { useRenameThread } from '@/lib/crew'
import type { ThreadRow } from '@/lib/open-threads'

// The thread's title in its address bar. An open thread's is a button that
// turns into a field: Enter or leaving it saves, Escape keeps the old one,
// and an empty one gives the thread back its first message's.
export function ThreadTitle({ row }: { row: ThreadRow }) {
	const rename = useRenameThread()
	const [draft, setDraft] = useState<string | null>(null)
	// Escape unmounts the field, which can blur it on the way out.
	const cancelled = useRef(false)
	if (row.closedAt) return row.title
	if (draft === null) {
		return (
			<button
				type="button"
				title="Rename thread"
				className="max-w-full truncate rounded-sm text-start hover:underline"
				data-testid="thread-title"
				onClick={() => {
					cancelled.current = false
					setDraft(row.thread.title ?? row.title)
				}}
			>
				{row.title}
			</button>
		)
	}
	const save = () => {
		setDraft(null)
		const title = draft.trim()
		if (cancelled.current || title === row.title) return
		if (title || row.thread.title) {
			rename.mutate({ root: row.root.id, title })
		}
	}
	return (
		<input
			// Opened by a click on the title, so focus follows it.
			// oxlint-disable-next-line jsx-a11y/no-autofocus
			autoFocus
			value={draft}
			maxLength={THREAD_TITLE_MAX}
			aria-label="Thread title"
			className="w-full min-w-0 rounded-sm bg-transparent font-semibold outline-none focus-visible:ring-1"
			data-testid="thread-title-input"
			onChange={(event) => setDraft(event.target.value)}
			onBlur={save}
			onKeyDown={(event) => {
				if (event.key === 'Enter') event.currentTarget.blur()
				if (event.key === 'Escape') {
					cancelled.current = true
					setDraft(null)
				}
			}}
		/>
	)
}
