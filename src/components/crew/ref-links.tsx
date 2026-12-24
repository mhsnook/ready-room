import { Children, createContext, useContext, type ReactNode } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import {
	documentRoomName,
	githubIssueUrl,
	type SharedPlaceType,
} from '../../../shared/crew'
import { itemRef } from '../../../shared/pull-request-items'
import { parkedStateLabels } from '../../../shared/rituals'
import { listTypes } from '../../../shared/thread-lists'
import { documentsQuery, threadsQuery } from '@/lib/crew'
import { documentStatus } from '@/lib/documents'
import { dayLabel } from '@/lib/format'
import { projectsQuery } from '@/lib/projects'
import { parkedQuery } from '@/lib/rituals'
import { placeLink, threadLink } from '@/lib/room-tabs'
import { resolveGithubRef, type RefTarget } from '@/lib/refs'
import { DocumentLink } from './document-link'
import { GithubItemCard } from './github-log'
import { MessageRef } from './message-ref'
import { RefCard } from './ref-card'

const refLinkClass = 'text-primary-700 underline'

// `block` is a link alone in its paragraph (remarkCrew), which a document draws
// as a chip.
export function RefLink({
	target,
	block = false,
	children,
}: {
	target: RefTarget
	block?: boolean
	children: ReactNode
}) {
	switch (target.kind) {
		case 'doc':
			return (
				<DocumentRef id={target.id} block={block}>
					{children}
				</DocumentRef>
			)
		case 'github':
			return <GithubLink target={target}>{children}</GithubLink>
		case 'thread':
			return (
				<Link
					{...threadLink(target.root)}
					className={refLinkClass}
					data-testid="crew-thread-link"
					data-key={target.root}
				>
					{Children.count(children) ? children : 'a thread'}
				</Link>
			)
		case 'message':
			return (
				<MessageRef id={target.id} className={refLinkClass}>
					{children}
				</MessageRef>
			)
		case 'room':
			return <RoomLink place={target.place}>{children}</RoomLink>
		case 'item':
			return <ItemLink id={target.id}>{children}</ItemLink>
		default:
			return target satisfies never
	}
}

// A document alone in its paragraph (`block`) is a chip with its current
// name, room and date. One in a sentence stays a link, with the author's
// text, or the current name for empty text as in `[](doc:3)`, and a card on
// hover.
function DocumentRef({
	id,
	block,
	children,
}: {
	id: number
	block: boolean
	children: ReactNode
}) {
	const { data: document } = useQuery({
		...documentsQuery(),
		select: (documents) => documents.find((item) => item.id === id),
	})
	if (!document) return <>{children}</>
	if (block) {
		return (
			<DocumentLink
				doc={id}
				className="bg-card text-meta hover:bg-primary-50 my-0.5 inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5"
				data-testid="crew-document-chip"
				data-key={document.name}
			>
				<FileText className="text-primary-700 size-3.5 shrink-0" />
				<span className="text-primary-700 min-w-0 truncate font-semibold">
					{document.name}
				</span>
				<span className="text-muted-foreground min-w-0 shrink-[4] truncate">
					{documentRoomName(document.room)} ·{' '}
					{document.at ? dayLabel(document.at) : 'not written yet'}
				</span>
			</DocumentLink>
		)
	}
	return (
		<RefCard
			testId="crew-document-card"
			testKey={document.name}
			trigger={
				<DocumentLink
					doc={id}
					className={refLinkClass}
					data-testid="crew-document-link"
					data-key={document.name}
				>
					<FileText className="me-0.5 inline size-[0.95em] align-[-0.1em]" />
					{Children.count(children) ? children : document.name}
				</DocumentLink>
			}
		>
			<p className="font-medium">{document.name}</p>
			<p className="text-muted-foreground mt-1">
				{documentRoomName(document.room)} · {documentStatus(document)}
			</p>
		</RefCard>
	)
}

// "p#41", an item a closed pull request left: it opens in its thread's
// sidebar, or on the parked list once the thread is closed and it is there.
export function ItemLink({
	id,
	children,
}: {
	id: number
	children: ReactNode
}) {
	const { data: thread } = useQuery({
		...threadsQuery(),
		select: ({ threads }) =>
			threads.find((one) => one.pullRequest.some((item) => item.id === id)),
	})
	const { data: listed } = useQuery({
		...parkedQuery(),
		select: (items) => items.find((item) => item.id === id),
	})
	const left = thread?.pullRequest.find((item) => item.id === id)
	const item = left ?? listed
	if (!item) return <>{children}</>
	const onList = left ? left.listed : listed
	const link = {
		className: refLinkClass,
		'data-testid': 'crew-item-link',
		'data-state': onList ? 'parked' : left?.to ? 'settled' : 'undecided',
		'data-key': id,
		children: Children.count(children) ? children : itemRef(id),
	}
	return (
		<RefCard
			testId="crew-item-card"
			testKey={String(id)}
			trigger={
				thread && !(thread.closedAt && onList) ? (
					<Link
						{...placeLink(thread.place)}
						search={{ thread: thread.root.id, item: id }}
						{...link}
					/>
				) : (
					<Link
						to="/settings/memories"
						search={{
							kind: 'parked',
							owner: listed?.project ?? thread?.project ?? undefined,
							item: id,
						}}
						{...link}
					/>
				)
			}
		>
			<p>{item.text}</p>
			<p className="text-muted-foreground mt-1 text-xs">
				{onList
					? `Parked: ${parkedStateLabels[onList.state]}`
					: left?.to
						? listTypes.pullRequest.name(left.to)
						: 'To decide'}
			</p>
		</RefCard>
	)
}

function RoomLink({
	place,
	children,
}: {
	place: SharedPlaceType
	children: ReactNode
}) {
	return (
		<Link
			{...placeLink(place)}
			className={refLinkClass}
			data-testid="crew-room-link"
			data-key={place}
		>
			{children}
		</Link>
	)
}

// The project a bare "#854" belongs to: the project whose room the text was
// written in, or null where no one project applies. Without a provider it
// is the project room in the URL, which is where a message is written; a
// document provides null, since documents live in agents' rooms.
export const RefScope = createContext<string | null | undefined>(undefined)

// The link needs only the projects' repositories; the GitHub log loads
// inside the card.
function GithubLink({
	target,
	children,
}: {
	target: Extract<RefTarget, { kind: 'github' }>
	children: ReactNode
}) {
	const provided = useContext(RefScope)
	const { key } = useParams({ strict: false })
	const { data: projects } = useQuery(projectsQuery())
	const at =
		projects &&
		resolveGithubRef(
			target,
			projects,
			provided === undefined ? (key ?? null) : provided
		)
	if (!at) return <>{children}</>
	const { repo, number } = at
	return (
		<RefCard
			testId="crew-github-card"
			testKey={String(number)}
			trigger={
				<a
					href={githubIssueUrl(repo, number)}
					target="_blank"
					rel="noreferrer"
					className={refLinkClass}
					data-testid="crew-github-link"
					data-key={number}
				>
					{Children.count(children) ? children : `#${number}`}
				</a>
			}
		>
			<GithubItemCard number={number} repo={repo} />
		</RefCard>
	)
}
