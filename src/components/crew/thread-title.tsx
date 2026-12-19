import { useState } from 'react'
import { THREAD_TITLE_MAX } from '../../../shared/crew'
import { useRenameThread } from '@/lib/crew'
import type { ThreadRow } from '@/lib/open-threads'

// The thread's title in its address bar. An open thread's is a button that
// turns into a field: Enter or leaving it saves, Escape keeps the old one,
// and an empty one gives the thread back its first message's.
export function ThreadTitle({ row }: { row: ThreadRow }) {
	const rename = useRenameThread()
	const [editing, setEditing] = useState(false)
	if (row.closedAt) return row.title
	if (!editing) {
		return (
			<button
				type="button"
				title="Rename thread"
				className="max-w-full truncate rounded-sm text-start hover:underline"
				data-testid="thread-title"
				onClick={() => setEditing(true)}
			>
				{row.title}
			</button>
		)
	}
	return (
		<input
			// Opened by a click on the title, so focus follows it.
			// oxlint-disable-next-line jsx-a11y/no-autofocus
			autoFocus
			defaultValue={row.title}
			maxLength={THREAD_TITLE_MAX}
			aria-label="Thread title"
			className="w-full min-w-0 rounded-sm bg-transparent font-semibold outline-none focus-visible:ring-1"
			data-testid="thread-title-input"
			onBlur={(event) => {
				setEditing(false)
				const title = event.currentTarget.value.trim()
				if (title !== row.title && (title || row.thread.title)) {
					rename.mutate({ root: row.root.id, title })
				}
			}}
			onKeyDown={(event) => {
				if (event.key === 'Escape') event.currentTarget.value = row.title
				if (event.key === 'Enter' || event.key === 'Escape') {
					event.currentTarget.blur()
				}
			}}
		/>
	)
}
