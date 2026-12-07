import { type FormEvent, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toastError } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import { documentStatus } from '@/lib/documents'
import {
	handbookQuery,
	useAddHandbookDocument,
	useEditHandbookDocument,
	useOrderHandbook,
	useSettleSuggestion,
} from '@/lib/handbook'
import { dayLabel } from '@/lib/format'
import {
	activeCrew,
	crewKeys,
	displayName,
	type CrewKey,
} from '../../../shared/crew'
import {
	HANDBOOK_DESCRIPTION_MAX,
	HANDBOOK_NAME_MAX,
	HANDBOOK_REQUIRED_MAX,
	HANDBOOK_REQUIRED_TOTAL,
	type HandbookDocumentType,
	type HandbookSuggestionType,
} from '../../../shared/handbook'
import { DocumentLink, useOpenDocument } from './document-link'
import { CrewText } from './crew-parts'
import { Empty, Section } from './workspace-parts'

const fail = (error: Error) => toastError(error.message)
const count = (n: number) => n.toLocaleString('en')

// The Ready Room's details, and the settings page: the crew's handbook, in
// the order every briefing lists it.
export function HandbookPanel() {
	const { data } = useSuspenseQuery(handbookQuery())
	const [adding, setAdding] = useState(false)
	const order = useOrderHandbook()
	const inForce = data.documents.filter((doc) => !doc.retiredAt)
	const retired = data.documents.filter((doc) => doc.retiredAt)
	// What the total cap cuts, beyond what each document's own cap does,
	// which its card says already.
	const over = data.reading.flatMap((reading) => {
		const ownCaps = inForce
			.filter((doc) => doc.readers.includes(reading.agent))
			.reduce((sum, doc) => sum + doc.left, 0)
		const left = reading.left - ownCaps
		return left > 0 ? [{ agent: reading.agent, left }] : []
	})
	const move = (index: number, by: -1 | 1) => {
		const ids = data.documents.map((doc) => doc.id)
		const from = ids.indexOf(inForce[index].id)
		const to = ids.indexOf(inForce[index + by].id)
		;[ids[from], ids[to]] = [ids[to], ids[from]]
		order.mutate(ids, { onError: fail })
	}
	return (
		<Section title="Handbook">
			<div className="space-y-4" data-testid="handbook-panel">
				<p className="text-muted-foreground text-sm">
					How you want the crew to work, in documents only you write. Every
					agent's briefing lists them with your description, and is told to read
					the one that governs its work. An agent you mark as a reader gets the
					text in its briefing, up to {count(HANDBOOK_REQUIRED_MAX)} characters
					a document and {count(HANDBOOK_REQUIRED_TOTAL)} in all.
				</p>
				{over.map((reading) => (
					<p
						key={reading.agent}
						className="text-warning-900 bg-warning-100 rounded px-3 py-2 text-sm"
						data-testid="handbook-reading-over"
						data-key={reading.agent}
					>
						{displayName(reading.agent)}'s required reading runs past the{' '}
						{count(HANDBOOK_REQUIRED_TOTAL)} characters a briefing carries in
						all: {count(reading.left)} more are left out, from the documents
						last in the order. {displayName(reading.agent)} is told to read them
						with read_document.
					</p>
				))}
				{inForce.length ? (
					<ol className="space-y-3">
						{inForce.map((doc, index) => (
							<li key={doc.id}>
								<HandbookCard
									document={doc}
									suggestions={data.suggestions.filter(
										(one) => one.document === doc.id
									)}
									onUp={index > 0 ? () => move(index, -1) : undefined}
									onDown={
										index < inForce.length - 1
											? () => move(index, 1)
											: undefined
									}
								/>
							</li>
						))}
					</ol>
				) : (
					<Empty>The handbook is empty.</Empty>
				)}
				{adding ? (
					<div className="bg-card rounded border p-3">
						<NewDocumentForm onDone={() => setAdding(false)} />
					</div>
				) : (
					<Button
						variant="dashed-w-full"
						onClick={() => setAdding(true)}
						data-testid="handbook-new"
					>
						New handbook document
					</Button>
				)}
				{retired.length > 0 && (
					<details data-testid="handbook-retired">
						<summary className="text-muted-foreground cursor-pointer text-sm">
							Retired · {retired.length}
						</summary>
						<ul className="mt-2 space-y-3">
							{retired.map((doc) => (
								<li key={doc.id}>
									<HandbookCard
										document={doc}
										suggestions={data.suggestions.filter(
											(one) => one.document === doc.id
										)}
									/>
								</li>
							))}
						</ul>
					</details>
				)}
			</div>
		</Section>
	)
}

function HandbookCard({
	document,
	suggestions,
	onUp,
	onDown,
}: {
	document: HandbookDocumentType
	suggestions: Array<HandbookSuggestionType>
	onUp?: () => void
	onDown?: () => void
}) {
	const [editing, setEditing] = useState(false)
	const edit = useEditHandbookDocument(document.id)
	const retired = !!document.retiredAt
	const toApply = suggestions.filter((one) => one.state === 'kept').length
	const readers = new Set<CrewKey>([...activeCrew, ...document.readers])
	const toggleReader = (agent: CrewKey) =>
		edit.mutate(
			{
				readers: document.readers.includes(agent)
					? document.readers.filter((one) => one !== agent)
					: [...document.readers, agent],
			},
			{ onError: fail }
		)
	if (editing) {
		return (
			<div className="bg-card rounded border p-3">
				<DocumentDetailsForm
					document={document}
					onDone={() => setEditing(false)}
				/>
			</div>
		)
	}
	return (
		<div
			className={cn(
				'bg-card space-y-2 rounded border p-3 text-sm',
				retired && 'bg-muted/50'
			)}
			data-testid="handbook-document"
			data-id={document.id}
			data-key={document.name}
		>
			<div className="flex items-center gap-1">
				<DocumentLink
					doc={document.id}
					className="me-auto flex min-w-0 items-center gap-2 font-semibold underline-offset-2 hover:underline"
					data-testid="handbook-open"
				>
					<FileText className="text-muted-foreground size-4 shrink-0" />
					<span className="truncate">{document.name}</span>
				</DocumentLink>
				{onUp !== undefined || onDown !== undefined ? (
					<>
						<Button
							variant="ghost"
							size="icon"
							aria-label={`Move ${document.name} up`}
							disabled={!onUp}
							onClick={onUp}
							data-testid="handbook-up"
						>
							<ArrowUp />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							aria-label={`Move ${document.name} down`}
							disabled={!onDown}
							onClick={onDown}
							data-testid="handbook-down"
						>
							<ArrowDown />
						</Button>
					</>
				) : null}
				<Button
					variant="ghost"
					size="sm"
					onClick={() => setEditing(true)}
					data-testid="handbook-edit"
				>
					Edit
				</Button>
			</div>
			{document.description ? (
				<p data-testid="handbook-description">{document.description}</p>
			) : (
				<p className="text-muted-foreground">
					No description: agents see only its name.
				</p>
			)}
			<p className="text-muted-foreground text-xs">
				{documentStatus(document)}
				{toApply > 0 &&
					` · ${toApply} kept ${toApply === 1 ? 'suggestion' : 'suggestions'} to apply`}
			</p>
			{document.left > 0 && document.readers.length > 0 && !retired && (
				<p
					className="text-warning-900 bg-warning-100 rounded px-2 py-1 text-xs"
					data-testid="handbook-over-cap"
				>
					{count(document.length)} characters, over the{' '}
					{count(HANDBOOK_REQUIRED_MAX)} a briefing carries: its readers get the
					first part, and {count(document.left)} characters are left out.
				</p>
			)}
			{!retired && (
				<fieldset>
					<legend className="text-muted-foreground mb-1 text-xs">
						Required reading for
					</legend>
					<div className="flex flex-wrap gap-1">
						{crewKeys
							.filter((agent) => readers.has(agent))
							.map((agent) => {
								const on = document.readers.includes(agent)
								return (
									<button
										key={agent}
										type="button"
										aria-pressed={on}
										disabled={edit.isPending}
										onClick={() => toggleReader(agent)}
										className={cn(
											'rounded-full border px-2.5 py-0.5 text-xs',
											on
												? 'border-neutral-900 bg-neutral-900 text-paper'
												: 'hover:bg-neutral-100'
										)}
										data-testid="handbook-reader"
										data-key={agent}
									>
										{displayName(agent)}
									</button>
								)
							})}
					</div>
				</fieldset>
			)}
			<div className="flex justify-end">
				<Button
					variant="ghost"
					size="sm"
					disabled={edit.isPending}
					onClick={() => edit.mutate({ retired: !retired }, { onError: fail })}
					data-testid={retired ? 'handbook-restore' : 'handbook-retire'}
				>
					{retired ? 'Put back in force' : 'Retire'}
				</Button>
			</div>
		</div>
	)
}

function NewDocumentForm({ onDone }: { onDone: () => void }) {
	const add = useAddHandbookDocument()
	const openDocument = useOpenDocument()
	const [name, setName] = useState('')
	const [description, setDescription] = useState('')
	const submit = (event: FormEvent) => {
		event.preventDefault()
		add.mutate(
			{ name, description },
			{
				onSuccess: ({ id }) => {
					onDone()
					openDocument(id)
				},
				onError: fail,
			}
		)
	}
	return (
		<form className="space-y-3" onSubmit={submit} data-testid="handbook-form">
			<NameAndDescription
				name={name}
				description={description}
				onName={setName}
				onDescription={setDescription}
			/>
			<p className="text-muted-foreground text-xs">
				Saving opens the new document, to write its text.
			</p>
			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={!name.trim() || add.isPending}
					data-testid="handbook-save"
				>
					Add it
				</Button>
			</div>
		</form>
	)
}

function DocumentDetailsForm({
	document,
	onDone,
}: {
	document: HandbookDocumentType
	onDone: () => void
}) {
	const edit = useEditHandbookDocument(document.id)
	const [name, setName] = useState(document.name)
	const [description, setDescription] = useState(document.description)
	const submit = (event: FormEvent) => {
		event.preventDefault()
		edit.mutate(
			{ name: name.trim(), description: description.trim() },
			{ onSuccess: onDone, onError: fail }
		)
	}
	return (
		<form className="space-y-3" onSubmit={submit} data-testid="handbook-form">
			<NameAndDescription
				name={name}
				description={description}
				onName={setName}
				onDescription={setDescription}
			/>
			<div className="flex justify-end gap-2">
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={!name.trim() || edit.isPending}
					data-testid="handbook-save"
				>
					Save
				</Button>
			</div>
		</form>
	)
}

function NameAndDescription({
	name,
	description,
	onName,
	onDescription,
}: {
	name: string
	description: string
	onName: (name: string) => void
	onDescription: (description: string) => void
}) {
	return (
		<>
			<div className="space-y-1">
				<Label htmlFor="handbook-name">Name</Label>
				<Input
					id="handbook-name"
					value={name}
					maxLength={HANDBOOK_NAME_MAX}
					placeholder="How we name branches"
					onChange={(event) => onName(event.target.value)}
					data-testid="handbook-name"
				/>
			</div>
			<div className="space-y-1">
				<Label htmlFor="handbook-description">
					What it covers, in a line every agent reads
				</Label>
				<Input
					id="handbook-description"
					value={description}
					maxLength={HANDBOOK_DESCRIPTION_MAX}
					placeholder="How branches are named, and when one is cut"
					onChange={(event) => onDescription(event.target.value)}
					data-testid="handbook-description-input"
				/>
			</div>
		</>
	)
}

// Beside an open handbook document: the suggestions the agents made for
// it that are not done with, to apply in the editor by hand.
export function HandbookSuggestions({ document }: { document: number }) {
	const { data } = useSuspenseQuery(handbookQuery())
	const open = data.suggestions.filter(
		(one) =>
			one.document === document &&
			(one.state === 'kept' || one.state === 'proposed')
	)
	if (!open.length) return null
	return (
		<Section title="Suggestions">
			<ul className="space-y-3" data-testid="handbook-suggestions">
				{open.map((suggestion) => (
					<li key={suggestion.id}>
						<Suggestion suggestion={suggestion} />
					</li>
				))}
			</ul>
		</Section>
	)
}

function Suggestion({ suggestion }: { suggestion: HandbookSuggestionType }) {
	const settle = useSettleSuggestion(suggestion.id)
	const agent = displayName(suggestion.agent)
	return (
		<div
			className="bg-card space-y-2 rounded border p-3 text-sm"
			data-testid="handbook-suggestion"
			data-id={suggestion.id}
			data-state={suggestion.state}
		>
			<p className="text-muted-foreground text-xs">
				{suggestion.state === 'kept'
					? `${agent}'s, kept ${dayLabel(suggestion.decidedAt ?? suggestion.at).toLowerCase()}`
					: `${agent}'s, waiting on its card in ${agent}'s room`}
			</p>
			<blockquote className="border-s-2 ps-3">
				<CrewText text={suggestion.passage} />
			</blockquote>
			<p>{suggestion.why}</p>
			{suggestion.state === 'kept' && (
				<div className="flex justify-end gap-2">
					<Button
						variant="ghost"
						size="sm"
						disabled={settle.isPending}
						onClick={() =>
							settle.mutate({ state: 'declined' }, { onError: fail })
						}
						data-testid="handbook-suggestion-drop"
					>
						Drop it
					</Button>
					<Button
						size="sm"
						disabled={settle.isPending}
						onClick={() =>
							settle.mutate({ state: 'applied' }, { onError: fail })
						}
						data-testid="handbook-suggestion-applied"
					>
						Applied
					</Button>
				</div>
			)}
		</div>
	)
}
