import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
	displayName,
	draftBody,
	isCrewKey,
	mainRepo,
	usernameWordsNote,
	type CrewMessageType,
	type GithubDraftType,
} from '../../../shared/crew'
import { itemRef } from '../../../shared/pull-request-items'
import { filedPrompt } from '@/lib/claude-session'
import { useFileDraft } from '@/lib/crew'
import { projectsQuery } from '@/lib/projects'
import { ClaudeSessionLink } from './claude-session-link'
import { CardActions, CrewText } from './crew-parts'
import { CardFrame } from './card-fold'
import { RefScope } from './ref-links'
import { openingLines } from '../../../shared/blocks'

const draftLabel = (draft: GithubDraftType) =>
	draft.type === 'issue'
		? draft.labels.includes('epic')
			? 'New epic for GitHub'
			: 'New issue for GitHub'
		: draft.type === 'milestone'
			? 'New milestone for GitHub'
			: `Comment on #${draft.issue} for GitHub`

// A draft an agent made for GitHub. The admin can edit it, then file it;
// what they file is published as it stands on the card. Their note to the
// agent stays in the room and never reaches GitHub.
export function GithubCard({
	message,
	draft,
}: {
	message: CrewMessageType
	draft: GithubDraftType
}) {
	const [shown, setShown] = useState(draft)
	const [editing, setEditing] = useState(false)
	const [note, setNote] = useState('')
	const file = useFileDraft()
	const open = !message.answer
	const agent = isCrewKey(message.author)
		? displayName(message.author)
		: 'the agent'
	// A card from before projects kept several repositories files to the
	// oldest project's main repository, as the room does.
	const { data: fallback } = useQuery({
		...projectsQuery(),
		select: (projects) => {
			const project = projects.find((item) => item.repos.length)
			return project ? { project: project.key, repo: mainRepo(project) } : null
		},
		enabled: !message.card?.repo,
	})
	const at = message.card?.repo ?? fallback ?? null
	const title = shown.type === 'comment' ? null : shown.title
	const filed = message.answer?.url

	return (
		<CardFrame
			message={message}
			label={draftLabel(shown)}
			summary={{ title: title ?? openingLines(draftBody(shown), 120) }}
			brief={[title, draftBody(shown), filed]}
			session={
				filed &&
				shown.type !== 'milestone' && (
					<ClaudeSessionLink
						prompt={filedPrompt(filed, [title, draftBody(shown)])}
						repo={at?.repo ?? null}
					/>
				)
			}
		>
			<div className="text-muted-foreground text-sm">
				<RefScope value={at?.project ?? null}>
					<CrewText text={message.body} />
				</RefScope>
			</div>
			{at?.repo && (
				<p
					className="text-muted-foreground text-xs"
					data-testid="github-draft-repo"
					data-key={at.repo}
				>
					{message.answer ? 'On' : 'For'} {at.repo}
				</p>
			)}
			{!!message.card?.usernameWords?.length && (
				<p
					className="text-muted-foreground text-xs"
					data-testid="github-draft-username-words"
				>
					{usernameWordsNote(message.card.usernameWords)}.
				</p>
			)}
			{!!message.card?.covers?.length && (
				<DraftCovers ids={message.card.covers} waiting={open} />
			)}
			{editing ? (
				<DraftEditor draft={shown} onChange={setShown} />
			) : (
				<RefScope value={at?.project ?? null}>
					<DraftView draft={shown} />
				</RefScope>
			)}
			{open && (
				<Textarea
					value={note}
					onChange={(event) => setNote(event.target.value)}
					placeholder={`Note to ${agent} (optional). It stays in this room, not on GitHub.`}
					rows={2}
					maxLength={2000}
					aria-label={`Note to ${agent}`}
					data-testid="github-draft-note"
				/>
			)}
			{file.isError && (
				<p className="text-danger-700 text-xs" data-testid="crew-card-error">
					{file.error.message}
				</p>
			)}
			<CardActions
				message={message}
				primary={
					open && (
						<>
							<Button
								size="sm"
								disabled={file.isPending}
								data-testid="crew-card-file"
								onClick={() =>
									file.mutate(
										{
											messageId: message.id,
											draft: shown,
											note: note.trim() || undefined,
										},
										{ onSuccess: () => setEditing(false) }
									)
								}
							>
								File it
							</Button>
							<Button
								size="sm"
								variant="ghost"
								aria-pressed={editing}
								data-testid="crew-card-edit"
								onClick={() => setEditing((on) => !on)}
							>
								<Pencil /> {editing ? 'Done editing' : 'Edit'}
							</Button>
						</>
					)
				}
			/>
		</CardFrame>
	)
}

function DraftView({ draft }: { draft: GithubDraftType }) {
	return (
		<div className="space-y-2 rounded border p-3" data-testid="github-draft">
			{draft.type !== 'comment' && (
				<p className="text-sm font-semibold">{draft.title}</p>
			)}
			{draft.type === 'issue' && (
				<p className="text-muted-foreground flex flex-wrap gap-1 text-xs">
					{draft.labels.map((label) => (
						<span key={label} className="bg-muted rounded px-1.5 py-0.5">
							{label}
						</span>
					))}
					{draft.milestoneTitle && <span>in {draft.milestoneTitle}</span>}
				</p>
			)}
			{draft.type === 'milestone' && draft.dueOn && (
				<p className="text-muted-foreground text-xs">Due {draft.dueOn}</p>
			)}
			<div className="max-h-96 overflow-y-auto text-sm">
				<CrewText text={draftBody(draft)} />
			</div>
		</div>
	)
}

function DraftEditor({
	draft,
	onChange,
}: {
	draft: GithubDraftType
	onChange: (draft: GithubDraftType) => void
}) {
	return (
		<div className="space-y-2" data-testid="github-draft-editor">
			{draft.type !== 'comment' && (
				<Input
					value={draft.title}
					onChange={(event) =>
						onChange({ ...draft, title: event.target.value })
					}
					aria-label="Title"
					data-testid="github-draft-title"
				/>
			)}
			{draft.type === 'issue' && (
				<Input
					value={draft.labels.join(', ')}
					onChange={(event) =>
						onChange({
							...draft,
							labels: event.target.value
								.split(',')
								.map((label) => label.trim())
								.filter(Boolean),
						})
					}
					aria-label="Labels, separated by commas"
					placeholder="Labels, separated by commas"
					data-testid="github-draft-labels"
				/>
			)}
			{draft.type === 'milestone' && (
				<Input
					type="date"
					value={draft.dueOn ?? ''}
					onChange={(event) =>
						onChange({ ...draft, dueOn: event.target.value || null })
					}
					aria-label="Due date"
					data-testid="github-draft-due"
				/>
			)}
			<Textarea
				value={draftBody(draft)}
				onChange={(event) =>
					onChange(
						draft.type === 'milestone'
							? { ...draft, description: event.target.value }
							: { ...draft, body: event.target.value }
					)
				}
				rows={14}
				className="font-mono text-xs"
				aria-label="Text, in Markdown"
				data-testid="github-draft-body"
			/>
		</div>
	)
}

// The items a closed pull request left that the draft holds.
export function DraftCovers({
	ids,
	waiting,
}: {
	ids: ReadonlyArray<number>
	waiting: boolean
}) {
	return (
		<div
			className="text-muted-foreground text-xs"
			data-testid="github-draft-covers"
			data-state={waiting ? 'waiting' : 'answered'}
		>
			<CrewText
				text={`${waiting ? 'Filing this settles' : 'Covers'} ${ids.map(itemRef).join(', ')}`}
			/>
		</div>
	)
}
